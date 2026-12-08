#include <node_api.h>
#include <atomic>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>

#ifdef _WIN32
#include <windows.h>
#include <userenv.h>
#include <sddl.h>
#include <bcrypt.h>
#include <softpub.h>
#include <wintrust.h>
#include <wincrypt.h>
#include <combaseapi.h>
#include <aclapi.h>
#include <winternl.h>
#include <mscat.h>
#include <securityappcontainer.h>

struct Owner;
struct CatalogState;
static void ReleaseConfined(Owner* owner);
static bool CloseCatalogState(Owner* owner);
static bool CloseBroker(Owner* owner);

static std::atomic<unsigned> ownerCount{0};
// A nominal VM type and the loaded module instance, not a bearer secret.
static const napi_type_tag ownerTypeTag = {0x7eb45bffb3ad486aULL, static_cast<uint64_t>(reinterpret_cast<uintptr_t>(&ownerCount))};
static bool ReserveOwner() {
  unsigned current = ownerCount.load();
  while (current < 32) {
    if (ownerCount.compare_exchange_weak(current, current + 1)) return true;
  }
  return false;
}

static void Close(HANDLE& handle) {
  if (handle && handle != INVALID_HANDLE_VALUE) CloseHandle(handle);
  handle = nullptr;
}

static bool CloseChecked(HANDLE& handle) {
  if (!handle || handle == INVALID_HANDLE_VALUE) return false;
  if (!CloseHandle(handle)) return false;
  handle = nullptr;
  return true;
}

struct Owner {
#ifdef SA_OWNER_TEST
  bool delayWrite = false;
  unsigned cleanupFailures = 0;
  unsigned closeFailures = 0;
  bool alterImageForTest = false;
  bool failImagePinForTest = false;
  unsigned catalogTrustCloseFailures = 0;
  unsigned catalogContextCloseFailures = 0;
  std::wstring policyFault;
#endif
  HANDLE job = nullptr;
  HANDLE process = nullptr;
  HANDLE input = nullptr;
  HANDLE output = nullptr;
  HANDLE broker = nullptr;
  std::vector<HANDLE> brokerEvents;
  bool brokerEnabled = false;
  bool effectRootPinned = false;
  std::wstring brokerName;
  std::atomic<bool> brokerReading{false}, brokerWriting{false}, brokerClosing{false};
  std::atomic<bool> brokerConnected{false}, brokerFailed{false};
  std::atomic<bool> stopping{false};
  std::atomic<bool> reading{false};
  std::atomic<bool> writing{false};
  std::atomic<bool> counted{true};
  std::mutex ioLock;
  HANDLE readerThread = nullptr;
  HANDLE writerThread = nullptr;
  bool confined = false;
  bool profileCreated = false;
  bool launched = false;
  std::atomic<DWORD> checkCheckpoint{0};
  HANDLE imageLock = nullptr;
  BY_HANDLE_FILE_INFORMATION imageIdentity{};
  HANDLE consoleLock = nullptr;
  BY_HANDLE_FILE_INFORMATION consoleIdentity{};
  std::vector<HANDLE> consoleDirectories;
  std::vector<BYTE> registryReadSid;
  std::wstring consolePath, consoleDigest, imageDigest;
  bool consoleAuthenticated = false;
  DWORD systemCheckpoint = 40;
  CatalogState* catalogState = nullptr;
  std::vector<HANDLE> directoryLocks;
  PSID packageSid = nullptr;
  std::wstring profileName, rootPath, imagePath, scratchPath, attemptIdentity;
  void ReleaseSlot() { if (counted.exchange(false)) ownerCount.fetch_sub(1); }
  ~Owner() {
    if (confined) ReleaseConfined(this);
    const bool uncertain = confined && (profileCreated || imageLock || !directoryLocks.empty()
      || consoleLock || !consoleDirectories.empty() || catalogState || broker || !brokerEvents.empty());
    if (job) { TerminateJobObject(job, 1); Close(job); }
    Close(process); Close(input); Close(output);
    Close(broker);
    for (HANDLE handle : brokerEvents) CloseHandle(handle);
    Close(imageLock);
    for (HANDLE handle : directoryLocks) CloseHandle(handle);
    CloseCatalogState(this);
    Close(consoleLock);
    for (HANDLE handle : consoleDirectories) CloseHandle(handle);
    if (packageSid) FreeSid(packageSid);
    if (!uncertain) ReleaseSlot();
  }
};

struct Operation {
  napi_threadsafe_function signal{};
  napi_deferred promise{};
  napi_ref ownerRef{};
  Owner* owner = nullptr;
  enum Kind { Write, Read, Stop, BrokerRead, BrokerWrite, BrokerClose } kind{};
  std::vector<unsigned char> bytes;
  bool success = false;
  bool eof = false;
  bool cancelled = false;
  bool peerVerified = false;
};

static bool BrokerPeerCurrent(Owner* owner, bool allowClosing = false);
static void ExecuteBroker(Operation* op);

static bool RegisterIoThread(Owner* owner, bool reader) {
  HANDLE thread = nullptr;
  if (!DuplicateHandle(GetCurrentProcess(), GetCurrentThread(), GetCurrentProcess(), &thread, 0, FALSE, DUPLICATE_SAME_ACCESS)) return false;
  std::lock_guard<std::mutex> guard(owner->ioLock);
  if (owner->stopping.load()) { Close(thread); return false; }
  if (reader) owner->readerThread = thread;
  else owner->writerThread = thread;
  return true;
}

static void ReleaseIoThread(Owner* owner, bool reader) {
  std::lock_guard<std::mutex> guard(owner->ioLock);
  if (reader) { Close(owner->readerThread); owner->reading.store(false); }
  else { Close(owner->writerThread); owner->writing.store(false); }
}

static DWORD WINAPI WatchWrite(void* raw) {
  HANDLE thread = static_cast<HANDLE>(raw);
  if (WaitForSingleObject(thread, 4000) == WAIT_TIMEOUT) {
    while (WaitForSingleObject(thread, 50) == WAIT_TIMEOUT) CancelSynchronousIo(thread);
  }
  CloseHandle(thread);
  return 0;
}

static bool StartWriteWatchdog(Owner* owner) {
  HANDLE observed = nullptr;
  {
    std::lock_guard<std::mutex> guard(owner->ioLock);
    if (!owner->writerThread || !DuplicateHandle(GetCurrentProcess(), owner->writerThread,
        GetCurrentProcess(), &observed, 0, FALSE, DUPLICATE_SAME_ACCESS)) return false;
  }
  HANDLE watchdog = CreateThread(nullptr, 0, WatchWrite, observed, 0, nullptr);
  if (!watchdog) { Close(observed); return false; }
  Close(watchdog);
  return true;
}

static bool String(napi_env env, napi_value value, std::wstring& result, size_t maximum) {
  size_t length = 0;
  if (napi_get_value_string_utf16(env, value, nullptr, 0, &length) != napi_ok || length > maximum) return false;
  std::vector<char16_t> buffer(length + 1);
  size_t actual = 0;
  if (napi_get_value_string_utf16(env, value, buffer.data(), buffer.size(), &actual) != napi_ok || actual != length) return false;
  result.clear();
  for (size_t i = 0; i < length; ++i) {
    if (buffer[i] == 0) return false;
    result.push_back(static_cast<wchar_t>(buffer[i]));
  }
  return true;
}

static bool AbsoluteLocal(const std::wstring& value) {
  return value.size() >= 3 && ((value[0] >= L'A' && value[0] <= L'Z') || (value[0] >= L'a' && value[0] <= L'z'))
    && value[1] == L':' && (value[2] == L'\\' || value[2] == L'/');
}

static std::wstring Quote(const std::wstring& value) {
  std::wstring out = L"\"";
  size_t slashes = 0;
  for (wchar_t ch : value) {
    if (ch == L'\\') { ++slashes; continue; }
    if (ch == L'\"') { out.append(slashes * 2 + 1, L'\\'); out.push_back(ch); }
    else { out.append(slashes, L'\\'); out.push_back(ch); }
    slashes = 0;
  }
  out.append(slashes * 2, L'\\');
  out.push_back(L'\"');
  return out;
}

static std::vector<wchar_t> Environment() {
  std::vector<std::wstring> items;
  for (const wchar_t* name : { L"PATH", L"SystemRoot", L"TEMP", L"TMP" }) {
    DWORD length = GetEnvironmentVariableW(name, nullptr, 0);
    if (!length || length > 32767) continue;
    std::vector<wchar_t> value(length);
    DWORD actual = GetEnvironmentVariableW(name, value.data(), length);
    if (!actual || actual >= length) continue;
    items.emplace_back(std::wstring(name) + L"=" + std::wstring(value.data(), actual));
  }
  std::vector<wchar_t> result;
  for (const auto& item : items) { result.insert(result.end(), item.begin(), item.end()); result.push_back(0); }
  result.push_back(0);
  if (result.size() == 1) result.push_back(0);
  return result;
}

static void Execute(napi_env, void* raw) {
  Operation* op = static_cast<Operation*>(raw);
  Owner* owner = op->owner;
  if (op->kind == Operation::BrokerRead || op->kind == Operation::BrokerWrite || op->kind == Operation::BrokerClose) {
    ExecuteBroker(op); return;
  }
  if (op->kind == Operation::Write) {
    if (!RegisterIoThread(owner, false)) { owner->writing.store(false); return; }
    if (!StartWriteWatchdog(owner)) { ReleaseIoThread(owner, false); return; }
    const ULONGLONG deadline = GetTickCount64() + 4000;
#ifdef SA_OWNER_TEST
    if (owner->delayWrite) Sleep(4500);
#endif
    size_t offset = 0;
    while (offset < op->bytes.size()) {
      if (owner->stopping.load() || GetTickCount64() >= deadline) break;
      DWORD written = 0;
      DWORD size = static_cast<DWORD>(op->bytes.size() - offset);
      if (!WriteFile(owner->input, op->bytes.data() + offset, size, &written, nullptr) || !written) break;
      offset += written;
    }
    op->success = offset == op->bytes.size();
    ReleaseIoThread(owner, false);
  } else if (op->kind == Operation::Read) {
    if (!RegisterIoThread(owner, true)) { owner->reading.store(false); return; }
    const ULONGLONG deadline = GetTickCount64() + 1000;
    bool idle = true;
    while (!owner->stopping.load() && GetTickCount64() < deadline) {
      DWORD available = 0;
      if (!PeekNamedPipe(owner->output, nullptr, 0, nullptr, &available, nullptr)) {
        idle = false;
        op->eof = GetLastError() == ERROR_BROKEN_PIPE;
        op->success = op->eof;
        break;
      }
      if (available > 0) {
        idle = false;
        op->bytes.resize(available < 12288 ? available : 12288);
        DWORD actual = 0;
        if (ReadFile(owner->output, op->bytes.data(), static_cast<DWORD>(op->bytes.size()), &actual, nullptr) && actual > 0) {
          op->bytes.resize(actual); op->success = true;
        } else {
          SecureZeroMemory(op->bytes.data(), op->bytes.size());
          op->bytes.clear();
          op->eof = GetLastError() == ERROR_BROKEN_PIPE;
          op->success = op->eof;
        }
        break;
      }
      Sleep(25);
    }
    if (!owner->stopping.load() && idle && GetTickCount64() >= deadline) op->success = true;
    ReleaseIoThread(owner, true);
  } else {
    owner->brokerClosing.store(true);
    { std::lock_guard<std::mutex> guard(owner->ioLock); if (owner->broker) CancelIoEx(owner->broker, nullptr); }
    if (!owner->job || !TerminateJobObject(owner->job, 1)) return;
    ULONGLONG deadline = GetTickCount64() + 15000;
    while (GetTickCount64() < deadline) {
      {
        std::lock_guard<std::mutex> guard(owner->ioLock);
        if (owner->readerThread) CancelSynchronousIo(owner->readerThread);
        if (owner->writerThread) CancelSynchronousIo(owner->writerThread);
      }
      JOBOBJECT_BASIC_ACCOUNTING_INFORMATION accounting{};
      if (!QueryInformationJobObject(owner->job, JobObjectBasicAccountingInformation, &accounting, sizeof(accounting), nullptr)) return;
      if (accounting.ActiveProcesses == 0 && !owner->reading.load() && !owner->writing.load()
          && !owner->brokerReading.load() && !owner->brokerWriting.load()) {
        if (owner->broker && !CloseBroker(owner)) return;
        const ULONGLONG now = GetTickCount64();
        if (!owner->process || now >= deadline
            || WaitForSingleObject(owner->process, static_cast<DWORD>(deadline - now)) != WAIT_OBJECT_0) return;
        const bool inputClosed = CloseChecked(owner->input);
        const bool outputClosed = CloseChecked(owner->output);
        const bool processClosed = CloseChecked(owner->process);
        if (!inputClosed || !outputClosed || !processClosed) return;
        if (!CloseHandle(owner->job)) return;
        owner->job = nullptr;
        if (!owner->confined) owner->ReleaseSlot();
        op->success = true;
        return;
      }
      Sleep(50);
    }
  }
}

static void Deliver(napi_env env, napi_value, void* raw, void*) {
  Operation* op = static_cast<Operation*>(raw);
  if (!env) return;
  napi_value value{};
  if (op->kind == Operation::BrokerRead && op->success && !op->bytes.empty() && !BrokerPeerCurrent(op->owner)) {
    // Completed bytes may be queued for JS when our own close starts. They
    // were authenticated on the native worker; discard them as cancellation.
    // A known peer/IO fault remains sticky and cannot take this branch.
    if (op->peerVerified && op->owner->brokerClosing.load() && !op->owner->brokerFailed.load()) {
      SecureZeroMemory(op->bytes.data(), op->bytes.size()); op->bytes.clear(); op->cancelled = true;
    } else op->owner->brokerFailed.store(true);
    op->success = false;
  }
  if (op->kind == Operation::BrokerClose) {
    napi_get_boolean(env, op->success && !op->owner->brokerFailed.load(), &value); napi_resolve_deferred(env, op->promise, value); return;
  }
  if (op->success) {
    if (op->kind == Operation::Stop) napi_create_string_utf8(env, "TERMINATED", NAPI_AUTO_LENGTH, &value);
    else if ((op->kind == Operation::Read || op->kind == Operation::BrokerRead) && !op->eof && op->bytes.empty()) napi_create_buffer(env, 0, nullptr, &value);
    else if ((op->kind == Operation::Read || op->kind == Operation::BrokerRead) && !op->eof) napi_create_buffer_copy(env, op->bytes.size(), op->bytes.data(), nullptr, &value);
    else if (op->kind == Operation::Read) napi_get_null(env, &value);
    else napi_get_undefined(env, &value);
    napi_resolve_deferred(env, op->promise, value);
  } else {
    napi_value message{}, error{};
    napi_create_string_utf8(env, "Process ownership unavailable", NAPI_AUTO_LENGTH, &message);
    napi_create_error(env, nullptr, message, &error);
    if (op->cancelled) {
      napi_value code{}; napi_create_string_utf8(env, "BROKER_CLOSED", NAPI_AUTO_LENGTH, &code);
      napi_set_named_property(env, error, "code", code);
    }
    napi_reject_deferred(env, op->promise, error);
  }
}

static void FinalizeOperation(napi_env env, void* raw, void*) {
  Operation* op = static_cast<Operation*>(raw);
  if (!op->bytes.empty()) SecureZeroMemory(op->bytes.data(), op->bytes.size());
  if (env && op->ownerRef) napi_delete_reference(env, op->ownerRef);
  delete op;
}

static DWORD WINAPI Worker(void* raw) {
  Operation* op = static_cast<Operation*>(raw);
  Execute(nullptr, op);
  napi_call_threadsafe_function(op->signal, nullptr, napi_tsfn_nonblocking);
  napi_release_threadsafe_function(op->signal, napi_tsfn_release);
  return 0;
}

static napi_value Rejected(napi_env env) {
  napi_deferred deferred{}; napi_value promise{}, message{}, error{};
  if (napi_create_promise(env, &deferred, &promise) != napi_ok
      || napi_create_string_utf8(env, "Process ownership unavailable", NAPI_AUTO_LENGTH, &message) != napi_ok
      || napi_create_error(env, nullptr, message, &error) != napi_ok) return nullptr;
  napi_reject_deferred(env, deferred, error);
  return promise;
}

static napi_value Queue(napi_env env, napi_callback_info info, Operation::Kind kind) {
  size_t argc = 2;
  napi_value args[2]{}, self{};
  if (napi_get_cb_info(env, info, &argc, args, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = nullptr;
  bool tagged = false;
  if (napi_check_object_type_tag(env, self, &ownerTypeTag, &tagged) != napi_ok || !tagged
      || napi_unwrap(env, self, reinterpret_cast<void**>(&owner)) != napi_ok || !owner) {
    napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  Operation* op = new Operation();
  op->owner = owner; op->kind = kind;
  if (kind == Operation::Write || kind == Operation::BrokerWrite) {
    bool isBuffer = false; void* data = nullptr; size_t size = 0;
    if (argc != 1 || napi_is_buffer(env, args[0], &isBuffer) != napi_ok || !isBuffer
      || napi_get_buffer_info(env, args[0], &data, &size) != napi_ok || size == 0 || size > 1048576) {
      delete op; napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
    }
    if (kind == Operation::BrokerWrite) {
      if (owner->stopping.load() || owner->brokerClosing.load() || owner->brokerFailed.load()
          || !BrokerPeerCurrent(owner) || owner->brokerWriting.exchange(true)) { delete op; return Rejected(env); }
    } else if (owner->stopping.load() || owner->writing.exchange(true)) { delete op; return Rejected(env); }
    const auto* begin = static_cast<unsigned char*>(data);
    op->bytes.assign(begin, begin + size);
  } else if (argc != 0) {
    delete op; napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  if (kind == Operation::Read && (owner->stopping.load() || owner->reading.exchange(true))) { delete op; return Rejected(env); }
  if (kind == Operation::BrokerRead && (owner->stopping.load() || owner->brokerClosing.load()
      || owner->brokerFailed.load() || !owner->brokerEnabled || owner->brokerReading.exchange(true))) { delete op; return Rejected(env); }
  if (kind == Operation::BrokerClose && (!owner->brokerEnabled || owner->brokerClosing.exchange(true))) { delete op; return Rejected(env); }
  if (kind == Operation::Stop && owner->stopping.exchange(true)) { delete op; return Rejected(env); }
  napi_value promise{}, name{};
  if (napi_create_reference(env, self, 1, &op->ownerRef) != napi_ok
      || napi_create_promise(env, &op->promise, &promise) != napi_ok
      || napi_create_string_utf8(env, "owned process", NAPI_AUTO_LENGTH, &name) != napi_ok
      || napi_create_threadsafe_function(env, nullptr, nullptr, name, 0, 1, op, FinalizeOperation, op, Deliver, &op->signal) != napi_ok) {
    if (kind == Operation::Read) owner->reading.store(false);
    if (kind == Operation::Write) owner->writing.store(false);
    if (kind == Operation::BrokerRead) owner->brokerReading.store(false);
    if (kind == Operation::BrokerWrite) owner->brokerWriting.store(false);
    if (kind == Operation::Stop && owner->job) TerminateJobObject(owner->job, 1);
    if (op->ownerRef) napi_delete_reference(env, op->ownerRef);
    if (!op->bytes.empty()) SecureZeroMemory(op->bytes.data(), op->bytes.size());
    delete op; napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  HANDLE thread = CreateThread(nullptr, 0, Worker, op, 0, nullptr);
  if (thread) CloseHandle(thread);
  else {
    if (kind == Operation::Read) owner->reading.store(false);
    if (kind == Operation::Write) owner->writing.store(false);
    if (kind == Operation::BrokerRead) owner->brokerReading.store(false);
    if (kind == Operation::BrokerWrite) owner->brokerWriting.store(false);
    if (kind == Operation::Stop && owner->job) TerminateJobObject(owner->job, 1);
    napi_call_threadsafe_function(op->signal, nullptr, napi_tsfn_nonblocking);
    napi_release_threadsafe_function(op->signal, napi_tsfn_release);
  }
  return promise;
}

static napi_value Write(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::Write); }
static napi_value Read(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::Read); }
static napi_value Stop(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::Stop); }
static napi_value BrokerRead(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::BrokerRead); }
static napi_value BrokerWrite(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::BrokerWrite); }
static napi_value BrokerClose(napi_env e, napi_callback_info i) { return Queue(e, i, Operation::BrokerClose); }
static void Finalize(napi_env, void* value, void*) { delete static_cast<Owner*>(value); }

#ifdef SA_OWNER_TEST
static std::wstring lastCreatedTestProfile;
static napi_value LastCreatedTestProfile(napi_env env, napi_callback_info) {
  napi_value value{};
  napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(lastCreatedTestProfile.c_str()), lastCreatedTestProfile.size(), &value);
  return value;
}
static napi_value OwnerCapacityUsed(napi_env env, napi_callback_info) {
  napi_value value{}; napi_create_uint32(env, ownerCount.load(), &value); return value;
}
#endif

static bool ProfileCleanup(Owner* owner) {
  if (!owner->confined || owner->job || owner->process || owner->reading.load() || owner->writing.load()
      || owner->brokerReading.load() || owner->brokerWriting.load()) return false;
  if (owner->broker && !CloseBroker(owner)) return false;
  for (HANDLE& event : owner->brokerEvents) if (event && !CloseChecked(event)) return false;
  owner->brokerEvents.clear();
  if (owner->profileCreated) {
#ifdef SA_OWNER_TEST
    if (owner->cleanupFailures > 0) { --owner->cleanupFailures; return false; }
#endif
    PSID derived = nullptr;
    if (FAILED(DeriveAppContainerSidFromAppContainerName(owner->profileName.c_str(), &derived))) return false;
    const bool same = EqualSid(derived, owner->packageSid) != FALSE;
    FreeSid(derived);
    if (!same || FAILED(DeleteAppContainerProfile(owner->profileName.c_str()))) return false;
    owner->profileCreated = false;
  }
#ifdef SA_OWNER_TEST
  if (owner->closeFailures > 0) { --owner->closeFailures; return false; }
#endif
  bool complete = true;
  if (!CloseCatalogState(owner)) return false;
  if (owner->consoleLock && !CloseChecked(owner->consoleLock)) complete = false;
  for (HANDLE& handle : owner->consoleDirectories) if (handle && !CloseChecked(handle)) complete = false;
  if (owner->imageLock && !CloseChecked(owner->imageLock)) complete = false;
  for (HANDLE& handle : owner->directoryLocks) if (handle && !CloseChecked(handle)) complete = false;
  if (!complete) return false;
  owner->directoryLocks.clear();
  owner->consoleDirectories.clear();
  owner->ReleaseSlot();
  return true;
}

static void ReleaseConfined(Owner* owner) {
  owner->brokerClosing.store(true);
  if (owner->broker) CancelIoEx(owner->broker, nullptr);
  // Finalization is conservative: unknown cleanup leaves the unique profile.
  bool stopped = !owner->launched;
  if (owner->job) {
    if (TerminateJobObject(owner->job, 1)) {
      const ULONGLONG deadline = GetTickCount64() + 15000;
      while (GetTickCount64() < deadline) {
        JOBOBJECT_BASIC_ACCOUNTING_INFORMATION info{};
        if (!QueryInformationJobObject(owner->job, JobObjectBasicAccountingInformation, &info, sizeof(info), nullptr)) break;
        if (info.ActiveProcesses == 0 && (!owner->process || WaitForSingleObject(owner->process, 0) == WAIT_OBJECT_0)) {
          stopped = true; break;
        }
        Sleep(25);
      }
    }
  } else if (!owner->process) stopped = true;
  if (stopped && !owner->reading.load() && !owner->writing.load() && !owner->brokerReading.load() && !owner->brokerWriting.load()) {
    bool complete = true;
    for (HANDLE* handle : {&owner->input, &owner->output, &owner->process, &owner->job})
      if (*handle && !CloseChecked(*handle)) complete = false;
    if (complete) ProfileCleanup(owner);
  }
}

static bool LocalPath(std::wstring& path) {
  for (wchar_t& c : path) if (c == L'/') c = L'\\';
  if (!AbsoluteLocal(path) || path.size() <= 3 || path.back() == L'\\') return false;
  size_t begin = 3;
  while (begin < path.size()) {
    size_t end = path.find(L'\\', begin);
    if (end == std::wstring::npos) end = path.size();
    auto part = path.substr(begin, end - begin);
    if (part.empty() || part == L"." || part == L".." || part.back() == L'.' || part.back() == L' '
        || part.find_first_of(L":*?\"<>|") != std::wstring::npos) return false;
    begin = end + 1;
  }
  return true;
}

static bool LockDirectories(const std::wstring& path, std::vector<HANDLE>& handles) {
  std::vector<std::wstring> parts{path.substr(0, 3)};
  for (size_t end = path.find(L'\\', 3); end != std::wstring::npos; end = path.find(L'\\', end + 1))
    parts.push_back(path.substr(0, end));
  if (parts.size() > 64) { SetLastError(ERROR_FILENAME_EXCED_RANGE); return false; }
  for (const auto& part : parts) {
    HANDLE directory = CreateFileW(part.c_str(), FILE_LIST_DIRECTORY | FILE_READ_ATTRIBUTES,
      FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING,
      FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    BY_HANDLE_FILE_INFORMATION info{};
    if (directory == INVALID_HANDLE_VALUE) return false;
    if (!GetFileInformationByHandle(directory, &info) || !(info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)
        || (info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) { CloseHandle(directory); return false; }
    handles.push_back(directory);
  }
  return true;
}

static bool TokenData(HANDLE token, TOKEN_INFORMATION_CLASS kind, std::vector<BYTE>& bytes) {
  DWORD needed = 0;
  GetTokenInformation(token, kind, nullptr, 0, &needed);
  if (!needed || needed > 65536) return false;
  bytes.resize(needed);
  return GetTokenInformation(token, kind, bytes.data(), needed, &needed) != FALSE;
}

static bool OwnSecurity(PSID package, bool writable, PSECURITY_DESCRIPTOR* descriptor) {
  HANDLE token = nullptr; std::vector<BYTE> user;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return false;
  const bool ok = TokenData(token, TokenUser, user);
  Close(token);
  if (!ok) return false;
  LPWSTR userText = nullptr, packageText = nullptr;
  if (!ConvertSidToStringSidW(reinterpret_cast<TOKEN_USER*>(user.data())->User.Sid, &userText)) return false;
  if (!ConvertSidToStringSidW(package, &packageText)) { LocalFree(userText); return false; }
  const std::wstring sddl = std::wstring(L"O:") + userText + L"D:P(A;OICI;FA;;;" + userText
    + L")(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;" + (writable ? L"FA" : L"GRGX")
    + L";;;" + packageText + L")S:(ML;OICI;NW;;;LW)";
  LocalFree(userText); LocalFree(packageText);
  return ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1, descriptor, nullptr) != FALSE;
}

static bool CreateBroker(Owner* owner) {
  HANDLE token = nullptr; std::vector<BYTE> user;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return false;
  const bool queried = TokenData(token, TokenUser, user); Close(token);
  if (!queried) return false;
  LPWSTR userText = nullptr, packageText = nullptr;
  if (!ConvertSidToStringSidW(reinterpret_cast<TOKEN_USER*>(user.data())->User.Sid, &userText)) return false;
  if (!ConvertSidToStringSidW(owner->packageSid, &packageText)) { LocalFree(userText); return false; }
  // Exact client data rights exclude FILE_CREATE_PIPE_INSTANCE (the append-data bit).
  const std::wstring sddl = std::wstring(L"O:") + userText + L"D:P(A;;FA;;;" + userText
    + L")(A;;FA;;;SY)(A;;FA;;;BA)(A;;0x00100003;;;" + packageText + L")S:(ML;;NW;;;LW)";
  const std::wstring expectedObjectPath = L"AppContainerNamedObjects\\" + std::wstring(packageText);
  LocalFree(userText); LocalFree(packageText);
  PSECURITY_DESCRIPTOR descriptor = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1, &descriptor, nullptr)) return false;
  HANDLE childToken = nullptr; std::vector<BYTE> actualPackage;
  ULONG required = 0; DWORD session = 0, sessionBytes = 0; bool namespaceOk = false; std::wstring objectPath;
  if (OpenProcessToken(owner->process, TOKEN_QUERY, &childToken)) {
    if (TokenData(childToken, TokenAppContainerSid, actualPackage)
        && GetTokenInformation(childToken, TokenSessionId, &session, sizeof(session), &sessionBytes)) {
      auto package = reinterpret_cast<TOKEN_APPCONTAINER_INFORMATION*>(actualPackage.data());
      if (package->TokenAppContainer && EqualSid(package->TokenAppContainer, owner->packageSid)) {
        GetAppContainerNamedObjectPath(childToken, nullptr, 0, nullptr, &required);
        if (required > 1 && required <= 4096) {
          std::vector<wchar_t> path(required + 1, 0);
          if (GetAppContainerNamedObjectPath(childToken, nullptr, static_cast<ULONG>(path.size()), path.data(), &required)
              && path.back() == 0 && std::wstring(path.data()) == expectedObjectPath) { objectPath.assign(path.data()); namespaceOk = true; }
        }
      }
    }
    if (!CloseChecked(childToken)) { owner->brokerEvents.push_back(childToken); namespaceOk = false; }
  }
  if (!namespaceOk) { LocalFree(descriptor); SetLastError(ERROR_ACCESS_DENIED); return false; }
  // LOCAL is translated for an AppContainer client, but remains literal in this desktop host.
  // Create the server in the original child's kernel-provided namespace, not the host's LOCAL alias.
  const std::wstring serverName = L"\\\\.\\pipe\\Sessions\\" + std::to_wstring(session) + L"\\" + objectPath + L"\\SuperAssistant.Broker."
    + owner->profileName.substr(owner->profileName.size() - 32);
  SECURITY_ATTRIBUTES security{sizeof(SECURITY_ATTRIBUTES), descriptor, FALSE};
  HANDLE pipe = CreateNamedPipeW(serverName.c_str(), PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | FILE_FLAG_FIRST_PIPE_INSTANCE,
    PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, 1, 65536, 65536, 4000, &security);
  LocalFree(descriptor);
  if (pipe == INVALID_HANDLE_VALUE) return false;
  owner->broker = pipe; owner->brokerEnabled = true;
  return true;
}

static void ObserveBrokerFault(Owner* owner) {
  if (!owner->broker || !owner->brokerConnected.load()) return;
  DWORD available = 0;
  if (!PeekNamedPipe(owner->broker, nullptr, 0, nullptr, &available, nullptr)) owner->brokerFailed.store(true);
}
static bool CloseBroker(Owner* owner) {
  owner->brokerClosing.store(true);
  { std::lock_guard<std::mutex> guard(owner->ioLock); ObserveBrokerFault(owner); if (owner->broker) CancelIoEx(owner->broker, nullptr); }
  const ULONGLONG deadline = GetTickCount64() + 4000;
  while ((owner->brokerReading.load() || owner->brokerWriting.load()) && GetTickCount64() < deadline) Sleep(5);
  std::lock_guard<std::mutex> guard(owner->ioLock);
  if (owner->brokerReading.load() || owner->brokerWriting.load()) return false;
  ObserveBrokerFault(owner);
  if (owner->broker && !CloseChecked(owner->broker)) return false;
  owner->brokerConnected.store(false);
  return owner->brokerEvents.empty();
}

enum class BrokerIoResult { Complete, Idle, Cancelled, Failed };
static BrokerIoResult BrokerIoFailed(Owner* owner) { owner->brokerFailed.store(true); return BrokerIoResult::Failed; }
static BrokerIoResult WaitBrokerIo(Owner* owner, HANDLE pipe, OVERLAPPED& operation, BOOL immediate, DWORD& actual) {
  const DWORD error = immediate ? ERROR_SUCCESS : GetLastError();
  bool idle = false;
  if (!immediate && error != ERROR_IO_PENDING) {
    if (error == ERROR_OPERATION_ABORTED && (owner->brokerClosing.load() || owner->stopping.load())) return BrokerIoResult::Cancelled;
    return BrokerIoFailed(owner);
  }
  if (!immediate) {
    const DWORD waited = WaitForSingleObject(operation.hEvent, 4000);
    if (waited != WAIT_OBJECT_0) { idle = waited == WAIT_TIMEOUT; CancelIoEx(pipe, &operation); }
  }
  const BOOL complete = GetOverlappedResult(pipe, &operation, &actual, TRUE);
  if (complete) return BrokerIoResult::Complete;
  const DWORD completedError = GetLastError();
  if (idle && completedError == ERROR_OPERATION_ABORTED) return BrokerIoResult::Idle;
  if (completedError == ERROR_OPERATION_ABORTED && (owner->brokerClosing.load() || owner->stopping.load())) return BrokerIoResult::Cancelled;
  return BrokerIoFailed(owner);
}
static bool CloseBrokerEvent(Owner* owner, HANDLE& event) {
  if (CloseChecked(event)) return true;
  std::lock_guard<std::mutex> guard(owner->ioLock);
  if (event && event != INVALID_HANDLE_VALUE) owner->brokerEvents.push_back(event);
  owner->brokerFailed.store(true); return false;
}
static void ExecuteBroker(Operation* op) {
  Owner* owner = op->owner;
  if (op->kind == Operation::BrokerClose) { op->success = CloseBroker(owner) && !owner->brokerFailed.load(); return; }
  const bool reading = op->kind == Operation::BrokerRead;
  HANDLE pipe = nullptr;
  { std::lock_guard<std::mutex> guard(owner->ioLock); pipe = owner->broker; }
  bool idle = false;
  do {
    if (owner->brokerClosing.load() || owner->stopping.load()) { op->cancelled = true; break; }
    if (!pipe || owner->brokerFailed.load()) break;
    if (reading && !owner->brokerConnected.load()) {
      OVERLAPPED operation{}; operation.hEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
      if (!operation.hEvent) break;
      const BOOL connected = ConnectNamedPipe(pipe, &operation);
      const DWORD error = connected ? ERROR_SUCCESS : GetLastError(); DWORD actual = 0;
      const BrokerIoResult result = error == ERROR_PIPE_CONNECTED ? BrokerIoResult::Complete
        : WaitBrokerIo(owner, pipe, operation, connected, actual);
      const bool closed = CloseBrokerEvent(owner, operation.hEvent);
      if (result == BrokerIoResult::Cancelled) { op->cancelled = true; break; }
      if (!closed || result == BrokerIoResult::Failed) break;
      if (result == BrokerIoResult::Idle) { idle = true; break; }
      // Reject even a silent impostor before reading or returning an idle frame.
      // The root process HANDLE remains held, so its PID cannot be recycled.
      ULONG client = 0;
      if (!GetNamedPipeClientProcessId(pipe, &client) || !owner->process
          || client != GetProcessId(owner->process)) break;
      owner->brokerConnected.store(true);
    }
    if (!owner->brokerConnected.load()) break;
    if (reading) op->bytes.resize(12288);
    size_t offset = 0;
    do {
      OVERLAPPED operation{}; operation.hEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
      if (!operation.hEvent) break;
      DWORD actual = 0;
      const BOOL immediate = reading
        ? ReadFile(pipe, op->bytes.data(), static_cast<DWORD>(op->bytes.size()), &actual, &operation)
        : WriteFile(pipe, op->bytes.data() + offset, static_cast<DWORD>(op->bytes.size() - offset), &actual, &operation);
      const BrokerIoResult result = WaitBrokerIo(owner, pipe, operation, immediate, actual);
      const bool closed = CloseBrokerEvent(owner, operation.hEvent);
      if (result == BrokerIoResult::Cancelled) { op->cancelled = true; break; }
      if (!closed || result == BrokerIoResult::Failed) break;
      if (result == BrokerIoResult::Idle) { idle = reading; break; }
      if (!actual) break;
      if (reading) { op->bytes.resize(actual); op->success = true; break; }
      offset += actual;
      if (offset == op->bytes.size()) { op->success = true; break; }
    } while (!owner->brokerClosing.load() && !owner->stopping.load());
  } while (false);
  if (reading && op->success && !op->bytes.empty()) {
    // Close waits for brokerReading to clear before releasing the pipe. Check
    // the actual original process/token/job/image while that handle is held.
    op->peerVerified = BrokerPeerCurrent(owner, true);
    if (!op->peerVerified) op->success = false;
  }
  if (idle) { op->bytes.clear(); op->success = true; }
  if (!op->success && !op->cancelled) owner->brokerFailed.store(true);
  if (reading) owner->brokerReading.store(false); else owner->brokerWriting.store(false);
}


static bool OwnedDirectory(HANDLE directory, PSECURITY_DESCRIPTOR expected) {
  BY_HANDLE_FILE_INFORMATION info{};
  if (!GetFileInformationByHandle(directory, &info) || !(info.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)
      || (info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) return false;
  PSID owner = nullptr, expectedOwner = nullptr; PACL actualAcl = nullptr, expectedAcl = nullptr;
  PSECURITY_DESCRIPTOR actual = nullptr; BOOL defaulted = FALSE, present = FALSE;
  if (GetSecurityInfo(directory, SE_FILE_OBJECT, OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
      &owner, nullptr, &actualAcl, nullptr, &actual) != ERROR_SUCCESS) return false;
  bool valid = false;
  do {
    SECURITY_DESCRIPTOR_CONTROL control{}; DWORD revision = 0;
    if (!GetSecurityDescriptorOwner(expected, &expectedOwner, &defaulted) || !owner || !expectedOwner || !EqualSid(owner, expectedOwner)
        || !GetSecurityDescriptorControl(actual, &control, &revision) || !(control & SE_DACL_PROTECTED)
        || !GetSecurityDescriptorDacl(expected, &present, &expectedAcl, &defaulted) || !present
        || !actualAcl || !expectedAcl || actualAcl->AceCount != expectedAcl->AceCount) break;
    valid = true;
    GENERIC_MAPPING mapping{FILE_GENERIC_READ, FILE_GENERIC_WRITE, FILE_GENERIC_EXECUTE, FILE_ALL_ACCESS};
    for (DWORD i = 0; i < actualAcl->AceCount; ++i) {
      ACCESS_ALLOWED_ACE *a = nullptr, *b = nullptr;
      if (!GetAce(actualAcl, i, reinterpret_cast<void**>(&a)) || !GetAce(expectedAcl, i, reinterpret_cast<void**>(&b))
          || a->Header.AceType != ACCESS_ALLOWED_ACE_TYPE || b->Header.AceType != ACCESS_ALLOWED_ACE_TYPE
          || a->Header.AceFlags != b->Header.AceFlags || !EqualSid(&a->SidStart, &b->SidStart)) { valid = false; break; }
      DWORD left = a->Mask, right = b->Mask; MapGenericMask(&left, &mapping); MapGenericMask(&right, &mapping);
      if (left != right) { valid = false; break; }
    }
  } while (false);
  LocalFree(actual);
  if (!valid) SetLastError(ERROR_ACCESS_DENIED);
  return valid;
}

static bool CreateOwnedDirectory(Owner* owner, const std::wstring& path, PSECURITY_DESCRIPTOR security) {
  if (owner->directoryLocks.empty()) return false;
  const auto leaf = path.substr(path.find_last_of(L'\\') + 1);
  UNICODE_STRING name{}; name.Buffer = const_cast<PWSTR>(leaf.c_str());
  name.Length = static_cast<USHORT>(leaf.size() * sizeof(wchar_t)); name.MaximumLength = name.Length;
  OBJECT_ATTRIBUTES attributes{}; attributes.Length = sizeof(attributes);
  std::wstring parent = path.substr(0, path.find_last_of(L'\\'));
  if (parent.size() == 2) parent.push_back(L'\\');
  HANDLE parentAccess = CreateFileW(parent.c_str(), FILE_ADD_SUBDIRECTORY | FILE_TRAVERSE | FILE_READ_ATTRIBUTES | SYNCHRONIZE,
    FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
  BY_HANDLE_FILE_INFORMATION parentInfo{};
  if (parentAccess == INVALID_HANDLE_VALUE) return false;
  if (!GetFileInformationByHandle(parentAccess, &parentInfo) || !(parentInfo.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)
      || (parentInfo.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) { Close(parentAccess); return false; }
  owner->directoryLocks.push_back(parentAccess);
  attributes.RootDirectory = parentAccess; attributes.ObjectName = &name;
  attributes.Attributes = OBJ_CASE_INSENSITIVE; attributes.SecurityDescriptor = security;
  IO_STATUS_BLOCK status{}; HANDLE directory = nullptr;
  const HMODULE module = GetModuleHandleW(L"ntdll.dll");
  const auto create = reinterpret_cast<decltype(&NtCreateFile)>(GetProcAddress(module, "NtCreateFile"));
  const auto translate = reinterpret_cast<decltype(&RtlNtStatusToDosError)>(GetProcAddress(module, "RtlNtStatusToDosError"));
  if (!create || !translate) { SetLastError(ERROR_NOT_SUPPORTED); return false; }
  const NTSTATUS result = create(&directory, FILE_LIST_DIRECTORY | FILE_READ_ATTRIBUTES | READ_CONTROL | SYNCHRONIZE, &attributes, &status, nullptr,
    FILE_ATTRIBUTE_DIRECTORY, FILE_SHARE_READ | FILE_SHARE_WRITE, FILE_CREATE,
    FILE_DIRECTORY_FILE | FILE_SYNCHRONOUS_IO_NONALERT, nullptr, 0);
  if (result < 0) { SetLastError(translate(result)); return false; }
  // The new directory is already held without delete sharing; there is no
  // create-then-open interval in which another directory can be substituted.
  owner->directoryLocks.push_back(directory);
  return status.Information == FILE_CREATED && OwnedDirectory(directory, security);
}
static bool HashFile(HANDLE file, DWORD expectedSize, std::wstring& digest);

static bool StableFile(const BY_HANDLE_FILE_INFORMATION& a, const BY_HANDLE_FILE_INFORMATION& b) {
  // Reading can advance last-access time; it is not executable identity.
  return a.dwFileAttributes == b.dwFileAttributes && a.dwVolumeSerialNumber == b.dwVolumeSerialNumber
    && a.nFileIndexHigh == b.nFileIndexHigh && a.nFileIndexLow == b.nFileIndexLow
    && a.nFileSizeHigh == b.nFileSizeHigh && a.nFileSizeLow == b.nFileSizeLow && a.nNumberOfLinks == b.nNumberOfLinks
    && std::memcmp(&a.ftCreationTime, &b.ftCreationTime, sizeof(FILETIME)) == 0
    && std::memcmp(&a.ftLastWriteTime, &b.ftLastWriteTime, sizeof(FILETIME)) == 0;
}

static bool CopyImage(const std::wstring& source, Owner* owner, PSECURITY_DESCRIPTOR descriptor, DWORD& checkpoint) {
  std::vector<HANDLE> parents;
  HANDLE input = nullptr, output = nullptr;
  bool success = false;
  do {
    checkpoint = 31;
    if (!LockDirectories(source, parents)) break;
    checkpoint = 32;
    input = CreateFileW(source.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING,
      FILE_FLAG_OPEN_REPARSE_POINT | FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
    BY_HANDLE_FILE_INFORMATION before{}, after{}, copied{}, pinned{};
    if (input == INVALID_HANDLE_VALUE || !GetFileInformationByHandle(input, &before)
        || (before.dwFileAttributes & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY))
        || before.nFileSizeHigh || before.nFileSizeLow == 0 || before.nFileSizeLow > 134217728) break;
    std::wstring sourceDigest;
    LARGE_INTEGER beginning{};
    if (!HashFile(input, before.nFileSizeLow, sourceDigest) || !SetFilePointerEx(input, beginning, nullptr, FILE_BEGIN)) break;
    SECURITY_ATTRIBUTES security{sizeof(SECURITY_ATTRIBUTES), descriptor, FALSE};
    checkpoint = 33;
    output = CreateFileW(owner->imagePath.c_str(), GENERIC_WRITE, FILE_SHARE_READ, &security, CREATE_NEW,
      FILE_ATTRIBUTE_NORMAL, nullptr);
    if (output == INVALID_HANDLE_VALUE) break;
    checkpoint = 34;
    std::vector<BYTE> buffer(262144); DWORD total = 0;
    while (total < before.nFileSizeLow) {
      DWORD size = 0, written = 0;
      const DWORD count = (before.nFileSizeLow - total) < buffer.size()
        ? before.nFileSizeLow - total : static_cast<DWORD>(buffer.size());
      if (!ReadFile(input, buffer.data(), count, &size, nullptr) || !size
          || !WriteFile(output, buffer.data(), size, &written, nullptr) || written != size) break;
      total += size;
    }
    SecureZeroMemory(buffer.data(), buffer.size());
    checkpoint = 35;
    if (total != before.nFileSizeLow || !GetFileInformationByHandle(input, &after)) break;
    checkpoint = 36;
    if (!StableFile(before, after)) { SetLastError(ERROR_FILE_INVALID); break; }
    checkpoint = 37;
    if (!FlushFileBuffers(output) || !GetFileInformationByHandle(output, &copied)) break;
    checkpoint = 38;
    if (!CloseChecked(output)) break;
#ifdef SA_OWNER_TEST
    if (owner->alterImageForTest) {
      HANDLE replacement = CreateFileW(owner->imagePath.c_str(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
      if (replacement != INVALID_HANDLE_VALUE) {
        LARGE_INTEGER at{}; at.QuadPart = 64; BYTE byte = 0; DWORD actual = 0;
        if (SetFilePointerEx(replacement, at, nullptr, FILE_BEGIN) && ReadFile(replacement, &byte, 1, &actual, nullptr) && actual == 1) {
          byte ^= 1; SetFilePointerEx(replacement, at, nullptr, FILE_BEGIN); WriteFile(replacement, &byte, 1, &actual, nullptr); FlushFileBuffers(replacement);
        }
        Close(replacement);
      }
    }
#endif
    checkpoint = 39;
    owner->imageLock = CreateFileW(owner->imagePath.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr,
      OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
#ifdef SA_OWNER_TEST
    if (owner->failImagePinForTest) {
      Close(owner->imageLock); owner->imageLock = INVALID_HANDLE_VALUE; SetLastError(ERROR_ACCESS_DENIED);
    }
#endif
    if (owner->imageLock == INVALID_HANDLE_VALUE) { owner->imageLock = nullptr; break; }
    if (!GetFileInformationByHandle(owner->imageLock, &pinned)
        || copied.dwVolumeSerialNumber != pinned.dwVolumeSerialNumber
        || copied.nFileIndexHigh != pinned.nFileIndexHigh || copied.nFileIndexLow != pinned.nFileIndexLow
        || copied.nFileSizeLow != pinned.nFileSizeLow || copied.nFileSizeHigh != pinned.nFileSizeHigh) break;
    std::wstring copiedDigest;
    if (!HashFile(owner->imageLock, pinned.nFileSizeLow, copiedDigest) || copiedDigest != sourceDigest) { SetLastError(ERROR_FILE_INVALID); break; }
    BY_HANDLE_FILE_INFORMATION verified{};
    if (!GetFileInformationByHandle(owner->imageLock, &verified) || !StableFile(pinned, verified)) break;
    owner->imageIdentity = verified;
    owner->imageDigest = copiedDigest;
    success = true;
  } while (false);
  const DWORD copyError = success ? ERROR_SUCCESS : GetLastError();
  Close(input); Close(output);
  for (HANDLE handle : parents) CloseHandle(handle);
  if (!success) SetLastError(copyError);
  return success;
}


static bool TokenAccess(HANDLE token, const std::wstring& sddl, bool& granted) {
  PSECURITY_DESCRIPTOR descriptor = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1, &descriptor, nullptr)) return false;
  GENERIC_MAPPING mapping{1, 2, 4, 7};
  std::vector<BYTE> privileges(4096); DWORD bytes = static_cast<DWORD>(privileges.size()), access = 0; BOOL status = FALSE;
  const BOOL checked = AccessCheck(descriptor, token, 1, &mapping,
    reinterpret_cast<PRIVILEGE_SET*>(privileges.data()), &bytes, &access, &status);
  const DWORD error = GetLastError();
  LocalFree(descriptor);
  if (!checked) { SetLastError(error); return false; }
  granted = status != FALSE && (access & 1) == 1;
  return true;
}
static bool LpacExclusion(HANDLE primary, PSID package) {
  HANDLE token = nullptr;
  if (!DuplicateToken(primary, SecurityIdentification, &token)) return false;
  LPWSTR text = nullptr;
  if (!ConvertSidToStringSidW(package, &text)) { Close(token); return false; }
  bool commonGranted = true, ownGranted = false;
  const bool checked = TokenAccess(token, L"O:SYG:SYD:(A;;0x1;;;WD)(A;;0x1;;;AC)", commonGranted)
    && TokenAccess(token, std::wstring(L"O:SYG:SYD:(A;;0x1;;;WD)(A;;0x1;;;") + text + L")", ownGranted);
  const DWORD error = GetLastError();
  LocalFree(text); Close(token);
  if (!checked) { SetLastError(error); return false; }
  if (commonGranted || !ownGranted) { SetLastError(ERROR_ACCESS_DENIED); return false; }
  return true;
}

static bool ConsoleCurrent(Owner* owner) {
  BY_HANDLE_FILE_INFORMATION current{};
  return owner && owner->consoleAuthenticated && owner->consoleLock && !owner->consoleDigest.empty()
    && GetFileInformationByHandle(owner->consoleLock, &current) && StableFile(current, owner->consoleIdentity);
}
// The held files and all ancestors deny write/delete replacement. This observes
// original mapped-image identity; it does not attest arbitrary process memory.
static int ConfinedImageKind(Owner* owner, HANDLE process) {
  wchar_t image[8192]{}; DWORD size = 8192; BY_HANDLE_FILE_INFORMATION current{};
  if (!owner || !QueryFullProcessImageNameW(process, 0, image, &size) || !size || size >= 8192) return 0;
  if (_wcsicmp(image, owner->imagePath.c_str()) == 0 && owner->imageLock
      && GetFileInformationByHandle(owner->imageLock, &current) && StableFile(current, owner->imageIdentity)) return 1;
  if (_wcsicmp(image, owner->consolePath.c_str()) == 0 && ConsoleCurrent(owner)) return 2;
  SetLastError(ERROR_ACCESS_DENIED);
  return 0;
}
static bool ConfinedProcess(Owner* owner, HANDLE process) {
  if (owner) owner->checkCheckpoint = 61;
  if (!owner || !owner->confined || !owner->profileCreated || !owner->launched
      || owner->stopping.load() || !owner->process || !owner->job || !owner->imageLock || !ConsoleCurrent(owner)
      || !process || WaitForSingleObject(process, 0) != WAIT_TIMEOUT) return false;
  HANDLE token = nullptr; DWORD app = 0, bytes = 0;
  std::vector<BYTE> sid, label, capabilities;
  bool ok = false;
  do {
    owner->checkCheckpoint = 62;
    if (!OpenProcessToken(process, TOKEN_QUERY | TOKEN_DUPLICATE, &token)) break;
    owner->checkCheckpoint = 63;
    if (!GetTokenInformation(token, TokenIsAppContainer, &app, sizeof(app), &bytes)) break;
    if (app != 1) { SetLastError(app); break; }
    owner->checkCheckpoint = 64;
    // Class 46 has no reliable Win32 retrieval contract. Check its documented
    // access semantics on this actual token, with an independent own-SID control.
    if (!LpacExclusion(token, owner->packageSid)) break;
    owner->checkCheckpoint = 65;
    if (!TokenData(token, TokenAppContainerSid, sid) || !TokenData(token, TokenIntegrityLevel, label)
        || !TokenData(token, TokenCapabilities, capabilities)) break;
    auto package = reinterpret_cast<TOKEN_APPCONTAINER_INFORMATION*>(sid.data());
    auto integrity = reinterpret_cast<TOKEN_MANDATORY_LABEL*>(label.data());
    owner->checkCheckpoint = 66;
    if (!package->TokenAppContainer || !EqualSid(package->TokenAppContainer, owner->packageSid)) break;
    owner->checkCheckpoint = 67;
    if (!IsValidSid(integrity->Label.Sid) || *GetSidSubAuthorityCount(integrity->Label.Sid) == 0) break;
    const DWORD integrityRid = *GetSidSubAuthority(integrity->Label.Sid, *GetSidSubAuthorityCount(integrity->Label.Sid) - 1);
    if (integrityRid != SECURITY_MANDATORY_LOW_RID) { SetLastError(integrityRid); break; }
    owner->checkCheckpoint = 68;
    auto actual = reinterpret_cast<TOKEN_GROUPS*>(capabilities.data());
    if (owner->registryReadSid.empty() || actual->GroupCount != 1 || !IsValidSid(actual->Groups[0].Sid)
        || !EqualSid(actual->Groups[0].Sid, owner->registryReadSid.data())
        || !(actual->Groups[0].Attributes & SE_GROUP_ENABLED)
        || (actual->Groups[0].Attributes & SE_GROUP_USE_FOR_DENY_ONLY)) { SetLastError(ERROR_ACCESS_DENIED); break; }
    BOOL inJob = FALSE; JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    owner->checkCheckpoint = 69;
    if (!IsProcessInJob(process, owner->job, &inJob) || !inJob
        || !QueryInformationJobObject(owner->job, JobObjectExtendedLimitInformation, &limits, sizeof(limits), nullptr)
        || !(limits.BasicLimitInformation.LimitFlags & JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE)
        || (limits.BasicLimitInformation.LimitFlags & (JOB_OBJECT_LIMIT_BREAKAWAY_OK | JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK))) break;
    owner->checkCheckpoint = 70;
    const int kind = ConfinedImageKind(owner, process);
    if (!kind || (process == owner->process && kind != 1)) break;
    ok = true;
  } while (false);
  Close(token);
  return ok;
}

struct ConfinedProcessIds { DWORD assigned = 0, count = 0; ULONG_PTR ids[64]{}; };
static bool ConfinedIds(Owner* owner, ConfinedProcessIds& ids) {
  return owner && owner->job && QueryInformationJobObject(owner->job, JobObjectBasicProcessIdList, &ids, sizeof(ids), nullptr)
    && ids.count > 0 && ids.count <= 64 && ids.assigned == ids.count;
}
static bool ConfinedCurrent(Owner* owner) {
  if (!owner || !ConfinedProcess(owner, owner->process)) return false;
  ConfinedProcessIds ids{};
  if (!ConfinedIds(owner, ids)) return false;
  const DWORD root = GetProcessId(owner->process); bool foundRoot = false;
  for (DWORD i = 0; i < ids.count; ++i) {
    if (ids.ids[i] == root) { foundRoot = true; continue; }
    if (!ids.ids[i] || ids.ids[i] > MAXDWORD) return false;
    HANDLE child = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, static_cast<DWORD>(ids.ids[i]));
    if (!child) return false;
    const bool checked = ConfinedProcess(owner, child); const DWORD error = GetLastError();
    Close(child);
    if (!checked) { SetLastError(error); return false; }
  }
  return foundRoot;
}

static Owner* TaggedOwner(napi_env env, napi_value value) {
  bool tagged = false; Owner* owner = nullptr;
  if (napi_check_object_type_tag(env, value, &ownerTypeTag, &tagged) != napi_ok || !tagged
      || napi_unwrap(env, value, reinterpret_cast<void**>(&owner)) != napi_ok || !owner || !owner->confined) return nullptr;
  return owner;
}

static napi_value NativeBool(napi_env env, bool value) {
  napi_value out{}; napi_get_boolean(env, value, &out); return out;
}

static napi_value InspectConfined(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self);
  if (!ConfinedCurrent(owner)) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
  napi_value result{}; napi_create_object(env, &result);
  auto boolean = [&](const char* name, bool value) { napi_set_named_property(env, result, name, NativeBool(env, value)); };
  auto number = [&](const char* name, uint32_t value) { napi_value item{}; napi_create_uint32(env, value, &item); napi_set_named_property(env, result, name, item); };
  auto text = [&](const char* name, const std::wstring& value) {
    napi_value item{}; napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(value.c_str()), value.size(), &item);
    napi_set_named_property(env, result, name, item);
  };
  boolean("appContainer", true); boolean("lessPrivileged", true); boolean("inJob", true);
  number("integrityRid", SECURITY_MANDATORY_LOW_RID); number("capabilities", 1);
  text("policyId", L"LPAC_REGISTRY_READ_CONSOLE_V1");
  number("pid", GetProcessId(owner->process));
  ConfinedProcessIds ids{};
  if (!ConfinedIds(owner, ids)) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
  napi_value processes{}; napi_create_array_with_length(env, ids.count, &processes);
  napi_value members{}; napi_create_array_with_length(env, ids.count, &members);
  for (DWORD i = 0; i < ids.count; ++i) {
    HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, static_cast<DWORD>(ids.ids[i]));
    if (!process) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
    const bool current = ConfinedProcess(owner, process);
    const int kind = current ? ConfinedImageKind(owner, process) : 0;
    const bool closed = CloseChecked(process);
    if (!kind || !closed) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
    napi_value pid{}, member{}, role{}, digest{};
    napi_create_uint32(env, static_cast<DWORD>(ids.ids[i]), &pid); napi_set_element(env, processes, i, pid);
    napi_create_object(env, &member); napi_set_named_property(env, member, "pid", pid);
    const auto& hash = kind == 1 ? owner->imageDigest : owner->consoleDigest;
    napi_create_string_utf8(env, kind == 1 ? "WORKLOAD" : "SYSTEM_CONSOLE", NAPI_AUTO_LENGTH, &role);
    napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(hash.c_str()), hash.size(), &digest);
    napi_set_named_property(env, member, "kind", role); napi_set_named_property(env, member, "sha256", digest);
    napi_set_element(env, members, i, member);
  }
  napi_set_named_property(env, result, "ownedProcessIds", processes);
  napi_set_named_property(env, result, "members", members);
  napi_value console{}, digest{}; napi_create_object(env, &console);
  napi_set_named_property(env, console, "catalogAuthenticated", NativeBool(env, true));
  napi_set_named_property(env, console, "microsoftRoot", NativeBool(env, true));
  napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(owner->consoleDigest.c_str()), owner->consoleDigest.size(), &digest);
  napi_set_named_property(env, console, "sha256", digest); napi_set_named_property(env, result, "systemConsole", console);
  text("instanceId", owner->profileName); text("profileName", owner->profileName);
  text("imagePath", owner->imagePath); text("scratchPath", owner->scratchPath);
  LPWSTR sid = nullptr;
  if (!ConvertSidToStringSidW(owner->packageSid, &sid)) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
  text("packageSid", sid); LocalFree(sid);
  sid = nullptr;
  if (!ConvertSidToStringSidW(owner->registryReadSid.data(), &sid)) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
  text("capabilitySid", sid); LocalFree(sid);
  return result;
}

static napi_value CleanupConfined(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self);
  return NativeBool(env, owner && ProfileCleanup(owner));
}

static napi_value VerifyConfined(napi_env env, napi_callback_info info) {
  size_t argc = 3; napi_value args[3]{}; std::wstring attempt;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 2
      || !String(env, args[1], attempt, 128)) return NativeBool(env, false);
  Owner* owner = TaggedOwner(env, args[0]);
  return NativeBool(env, owner && owner->attemptIdentity == attempt && ConfinedCurrent(owner));
}

static bool BrokerPeerCurrent(Owner* owner, bool allowClosing) {
  if (!owner || !owner->brokerEnabled || owner->stopping.load() || (!allowClosing && owner->brokerClosing.load())
      || owner->brokerFailed.load() || !owner->brokerConnected.load()) return false;
  std::lock_guard<std::mutex> guard(owner->ioLock);
  ULONG pid = 0;
  return owner->broker && owner->process && GetNamedPipeClientProcessId(owner->broker, &pid)
    && pid == GetProcessId(owner->process) && ConfinedCurrent(owner);
}
static napi_value VerifyBroker(napi_env env, napi_callback_info info) {
  size_t argc = 3; napi_value args[3]{}; std::wstring attempt;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 2
      || !String(env, args[1], attempt, 128)) return NativeBool(env, false);
  Owner* owner = TaggedOwner(env, args[0]);
  return NativeBool(env, owner && owner->attemptIdentity == attempt && BrokerPeerCurrent(owner));
}
// Bounded observation only. It never creates a peer, drain credential or terminal authority.
static napi_value BrokerStatus(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self);
  if (!owner || !owner->brokerEnabled) { napi_throw_error(env, nullptr, "Broker observation unavailable"); return nullptr; }
  napi_value out{}, exit{}; napi_create_object(env, &out);
  napi_set_named_property(env, out, "connected", NativeBool(env, owner->brokerConnected.load()));
  napi_set_named_property(env, out, "failed", NativeBool(env, owner->brokerFailed.load()));
  DWORD code = 0;
  if (owner->process && GetExitCodeProcess(owner->process, &code) && code != STILL_ACTIVE) napi_create_uint32(env, code, &exit);
  else napi_get_null(env, &exit);
  napi_set_named_property(env, out, "exitCode", exit);
  return out;
}

#ifdef SA_OWNER_TEST
// Test-only observation of this owned object's locator, never an authority token.
static napi_value BrokerTestWaitRead(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  Owner* owner = TaggedOwner(env, self);
  if (!owner || !owner->brokerEnabled) return NativeBool(env, false);
  const ULONGLONG deadline = GetTickCount64() + 4000;
  while (owner->brokerReading.load() && GetTickCount64() < deadline) Sleep(5);
  return NativeBool(env, !owner->brokerReading.load() && !owner->brokerFailed.load());
}
static napi_value BrokerTestEndpoint(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self); ULONG session = 0; LPWSTR sid = nullptr;
  if (!owner || !owner->broker || !GetNamedPipeServerSessionId(owner->broker, &session)
      || !ConvertSidToStringSidW(owner->packageSid, &sid)) {
    napi_throw_error(env, nullptr, "Owned endpoint unavailable"); return nullptr;
  }
  const std::wstring path = L"\\\\.\\pipe\\Sessions\\" + std::to_wstring(session)
    + L"\\AppContainerNamedObjects\\" + sid + L"\\SuperAssistant.Broker."
    + owner->profileName.substr(owner->profileName.size() - 32);
  LocalFree(sid); napi_value result{};
  napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(path.c_str()), path.size(), &result);
  return result;
}
static napi_value BrokerTestWaitExit(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self);
  if (!owner || !owner->process || !owner->brokerEnabled) { napi_throw_error(env, nullptr, "Owned peer unavailable"); return nullptr; }
  const ULONGLONG deadline = GetTickCount64() + 4000;
  const bool exited = WaitForSingleObject(owner->process, 4000) == WAIT_OBJECT_0;
  while (exited && owner->brokerReading.load() && GetTickCount64() < deadline) Sleep(1);
  napi_value result{}; napi_create_object(env, &result);
  napi_set_named_property(env, result, "exited", NativeBool(env, exited));
  napi_set_named_property(env, result, "readCompleted", NativeBool(env, !owner->brokerReading.load()));
  napi_set_named_property(env, result, "failed", NativeBool(env, owner->brokerFailed.load()));
  return result;
}
static napi_value BrokerAccessForTest(napi_env env, napi_callback_info info) {
  size_t argc = 3; napi_value args[3]{}; HANDLE existing = nullptr;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 2) return nullptr;
  Owner* attacker = TaggedOwner(env, args[0]); Owner* target = TaggedOwner(env, args[1]);
  // Never replace a pre-existing thread security context, nor accept an arbitrary token/path.
  if (OpenThreadToken(GetCurrentThread(), TOKEN_QUERY, TRUE, &existing)) {
    Close(existing); napi_throw_error(env, nullptr, "Owned IPC token probe unavailable"); return nullptr;
  }
  if (GetLastError() != ERROR_NO_TOKEN || !attacker || !target || attacker == target
      || !ConfinedCurrent(attacker) || !ConfinedCurrent(target) || !target->broker) {
    napi_throw_error(env, nullptr, "Owned IPC token probe unavailable"); return nullptr;
  }
  ULONG session = 0; LPWSTR sid = nullptr; HANDLE primary = nullptr, token = nullptr, opened = nullptr;
  bool prepared = false;
  std::wstring path;
  if (GetNamedPipeServerSessionId(target->broker, &session) && ConvertSidToStringSidW(target->packageSid, &sid)) {
    path = L"\\??\\pipe\\Sessions\\" + std::to_wstring(session) + L"\\AppContainerNamedObjects\\" + sid
      + L"\\SuperAssistant.Broker." + target->profileName.substr(target->profileName.size() - 32);
    LocalFree(sid);
    prepared = OpenProcessToken(attacker->process, TOKEN_QUERY | TOKEN_DUPLICATE, &primary)
      && DuplicateTokenEx(primary, TOKEN_QUERY | TOKEN_IMPERSONATE, nullptr, SecurityImpersonation, TokenImpersonation, &token);
  }
  const auto create = reinterpret_cast<decltype(&NtCreateFile)>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtCreateFile"));
  const auto translate = reinterpret_cast<decltype(&RtlNtStatusToDosError)>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlNtStatusToDosError"));
  DWORD error = ERROR_SUCCESS; bool openedOk = false;
  if (prepared && create && translate && ImpersonateLoggedOnUser(token)) {
    UNICODE_STRING name{}; name.Buffer = const_cast<PWSTR>(path.c_str());
    name.Length = static_cast<USHORT>(path.size() * sizeof(wchar_t)); name.MaximumLength = name.Length;
    SECURITY_QUALITY_OF_SERVICE qos{sizeof(qos), SecurityIdentification, SECURITY_STATIC_TRACKING, FALSE};
    OBJECT_ATTRIBUTES attributes{}; attributes.Length = sizeof(attributes); attributes.ObjectName = &name;
    attributes.Attributes = OBJ_CASE_INSENSITIVE; attributes.SecurityQualityOfService = &qos;
    IO_STATUS_BLOCK status{};
    const NTSTATUS result = create(&opened, FILE_READ_DATA | FILE_WRITE_DATA | SYNCHRONIZE, &attributes,
      &status, nullptr, 0, 0, FILE_OPEN, FILE_SYNCHRONOUS_IO_NONALERT, nullptr, 0);
    error = result < 0 ? translate(result) : ERROR_SUCCESS; openedOk = result >= 0;
    if (!RevertToSelf()) {
      napi_fatal_error("Owned IPC token probe", NAPI_AUTO_LENGTH, "Thread security context restoration failed", NAPI_AUTO_LENGTH);
      return nullptr;
    }
  } else { prepared = false; error = GetLastError(); }
  for (HANDLE* handle : {&opened, &token, &primary}) {
    if (*handle && !CloseChecked(*handle)) { attacker->brokerEvents.push_back(*handle); prepared = false; }
  }
  if (!prepared) { napi_throw_error(env, nullptr, "Owned IPC token probe unavailable"); return nullptr; }
  napi_value out{}, code{}; napi_create_object(env, &out);
  napi_set_named_property(env, out, "opened", NativeBool(env, openedOk)); napi_create_uint32(env, error, &code);
  napi_set_named_property(env, out, "error", code); return out;
}
#endif


static std::atomic<unsigned> runtimeFileCount{0};
static const napi_type_tag runtimeFileTag = {0xb4b2ae50bd1a4ef6ULL, static_cast<uint64_t>(reinterpret_cast<uintptr_t>(&runtimeFileCount))};
struct RuntimeFile {
  HANDLE file = nullptr;
  std::vector<HANDLE> directories;
  BY_HANDLE_FILE_INFORMATION identity{};
  std::wstring root, relative, path, digest;
  bool counted = false;
};
static bool RuntimeFileClose(RuntimeFile* file) {
  if (file->file && !CloseChecked(file->file)) return false;
  bool complete = true;
  for (HANDLE& directory : file->directories) if (directory && !CloseChecked(directory)) complete = false;
  if (!complete) return false;
  file->directories.clear();
  if (file->counted) { runtimeFileCount.fetch_sub(1); file->counted = false; }
  return true;
}
static void FinalizeRuntimeFile(napi_env, void* value, void*) {
  auto* file = static_cast<RuntimeFile*>(value);
  RuntimeFileClose(file); // An uncertain close retains its capacity slot.
  delete file;
}
static bool RuntimeFileCurrent(RuntimeFile* file) {
  BY_HANDLE_FILE_INFORMATION current{};
  return file && file->file && GetFileInformationByHandle(file->file, &current) && StableFile(current, file->identity);
}
static RuntimeFile* TaggedRuntimeFile(napi_env env, napi_value value) {
  bool tagged = false; RuntimeFile* file = nullptr;
  if (napi_check_object_type_tag(env, value, &runtimeFileTag, &tagged) != napi_ok || !tagged
      || napi_unwrap(env, value, reinterpret_cast<void**>(&file)) != napi_ok) return nullptr;
  return file;
}
static bool HexDigest(const std::wstring& digest) {
  return digest.size() == 64 && digest.find_first_not_of(L"0123456789abcdef") == std::wstring::npos;
}
static bool HashFile(HANDLE file, DWORD expectedSize, std::wstring& digest) {
  BCRYPT_ALG_HANDLE algorithm = nullptr; BCRYPT_HASH_HANDLE hash = nullptr;
  std::vector<BYTE> object, buffer(262144); BYTE result[32]{};
  DWORD objectSize = 0, bytes = 0; bool success = false;
  do {
    if (BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA256_ALGORITHM, nullptr, 0) < 0
        || BCryptGetProperty(algorithm, BCRYPT_OBJECT_LENGTH, reinterpret_cast<PUCHAR>(&objectSize), sizeof(objectSize), &bytes, 0) < 0
        || objectSize == 0 || objectSize > 65536) break;
    object.resize(objectSize);
    if (BCryptCreateHash(algorithm, &hash, object.data(), objectSize, nullptr, 0, 0) < 0) break;
    DWORD total = 0; const ULONGLONG deadline = GetTickCount64() + 5000;
    while (total < expectedSize && GetTickCount64() < deadline) {
      const DWORD count = expectedSize - total < buffer.size() ? expectedSize - total : static_cast<DWORD>(buffer.size());
      DWORD actual = 0;
      if (!ReadFile(file, buffer.data(), count, &actual, nullptr) || !actual || BCryptHashData(hash, buffer.data(), actual, 0) < 0) break;
      total += actual;
    }
    if (total != expectedSize || BCryptFinishHash(hash, result, sizeof(result), 0) < 0) break;
    const wchar_t* hex = L"0123456789abcdef"; digest.clear();
    for (BYTE b : result) { digest.push_back(hex[b >> 4]); digest.push_back(hex[b & 15]); }
    success = true;
  } while (false);
  SecureZeroMemory(result, sizeof(result)); SecureZeroMemory(buffer.data(), buffer.size());
  if (hash) BCryptDestroyHash(hash);
  if (!object.empty()) SecureZeroMemory(object.data(), object.size());
  if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0);
  return success;
}
struct CatalogState {
  HCATADMIN admin = nullptr;
  HCATINFO catalog = nullptr;
  HANDLE member = nullptr, file = nullptr;
  std::vector<HANDLE> directories;
  std::vector<BYTE> hash;
  std::wstring path, memberPath, tag;
  WINTRUST_CATALOG_INFO subject{};
  WINTRUST_DATA trust{};
  bool trustOpened = false;
  decltype(&CryptCATAdminReleaseCatalogContext) releaseCatalog = nullptr;
  decltype(&CryptCATAdminReleaseContext) releaseAdmin = nullptr;
};
static bool CloseCatalogState(Owner* owner) {
  CatalogState* state = owner->catalogState;
  if (!state) return true;
  if (state->trustOpened) {
#ifdef SA_OWNER_TEST
    if (owner->catalogTrustCloseFailures > 0) { --owner->catalogTrustCloseFailures; SetLastError(ERROR_ACCESS_DENIED); return false; }
#endif
    GUID action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    state->trust.dwStateAction = WTD_STATEACTION_CLOSE;
    if (WinVerifyTrust(reinterpret_cast<HWND>(INVALID_HANDLE_VALUE), &action, &state->trust) != ERROR_SUCCESS) return false;
    state->trustOpened = false;
  }
  if (state->catalog) {
    if (!state->releaseCatalog || !state->releaseCatalog(state->admin, state->catalog, 0)) return false;
    state->catalog = nullptr;
  }
  if (state->admin) {
#ifdef SA_OWNER_TEST
    if (owner->catalogContextCloseFailures > 0) { --owner->catalogContextCloseFailures; SetLastError(ERROR_ACCESS_DENIED); return false; }
#endif
    if (!state->releaseAdmin || !state->releaseAdmin(state->admin, 0)) return false;
    state->admin = nullptr;
  }
  bool complete = true;
  if (state->member && !CloseChecked(state->member)) complete = false;
  if (state->file && !CloseChecked(state->file)) complete = false;
  for (HANDLE& handle : state->directories) if (handle && !CloseChecked(handle)) complete = false;
  if (!complete) return false;
  delete state; owner->catalogState = nullptr;
  return true;
}
static bool PolicyFault(Owner* owner, const wchar_t* fault) {
#ifdef SA_OWNER_TEST
  return owner->policyFault == fault;
#else
  (void)owner; (void)fault; return false;
#endif
}
static bool SameResolvedFile(HANDLE file, const std::wstring& expected) {
  wchar_t path[8192]{};
  const DWORD length = GetFinalPathNameByHandleW(file, path, 8192, FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
  if (!length || length >= 8192) return false;
  std::wstring actual(path, length);
  if (actual.rfind(L"\\\\?\\", 0) == 0) actual.erase(0, 4);
  return _wcsicmp(actual.c_str(), expected.c_str()) == 0;
}
static bool NamedCapabilitySid(const wchar_t* name, std::vector<BYTE>& sid) {
  using Derive = BOOL (WINAPI*)(LPCWSTR, PSID**, DWORD*, PSID**, DWORD*);
  const auto derive = reinterpret_cast<Derive>(GetProcAddress(GetModuleHandleW(L"kernelbase.dll"), "DeriveCapabilitySidsFromName"));
  if (!derive) return false;
  PSID *groups = nullptr, *capabilities = nullptr; DWORD groupCount = 0, capabilityCount = 0; bool ok = false;
  if (derive(name, &groups, &groupCount, &capabilities, &capabilityCount) && capabilityCount == 1
      && capabilities && IsValidSid(capabilities[0])) {
    const DWORD bytes = GetLengthSid(capabilities[0]);
    if (bytes > 0 && bytes <= SECURITY_MAX_SID_SIZE) { sid.resize(bytes); ok = CopySid(bytes, sid.data(), capabilities[0]) != FALSE; }
  }
  for (DWORD i = 0; groups && i < groupCount; ++i) LocalFree(groups[i]);
  for (DWORD i = 0; capabilities && i < capabilityCount; ++i) LocalFree(capabilities[i]);
  if (groups) LocalFree(groups);
  if (capabilities) LocalFree(capabilities);
  return ok;
}
static bool AuthenticateSystemCatalog(Owner* owner, const std::wstring& windows) {
  if (owner->catalogState) return false;
  auto* state = new CatalogState(); owner->catalogState = state;
  bool authenticated = false;
  const HMODULE library = GetModuleHandleW(L"wintrust.dll");
  const auto acquire = reinterpret_cast<decltype(&CryptCATAdminAcquireContext2)>(GetProcAddress(library, "CryptCATAdminAcquireContext2"));
  const auto calculate = reinterpret_cast<decltype(&CryptCATAdminCalcHashFromFileHandle2)>(GetProcAddress(library, "CryptCATAdminCalcHashFromFileHandle2"));
  const auto enumerate = reinterpret_cast<decltype(&CryptCATAdminEnumCatalogFromHash)>(GetProcAddress(library, "CryptCATAdminEnumCatalogFromHash"));
  const auto info = reinterpret_cast<decltype(&CryptCATCatalogInfoFromContext)>(GetProcAddress(library, "CryptCATCatalogInfoFromContext"));
  state->releaseCatalog = reinterpret_cast<decltype(state->releaseCatalog)>(GetProcAddress(library, "CryptCATAdminReleaseCatalogContext"));
  state->releaseAdmin = reinterpret_cast<decltype(state->releaseAdmin)>(GetProcAddress(library, "CryptCATAdminReleaseContext"));
  do {
    owner->systemCheckpoint = 43;
    if (!acquire || !calculate || !enumerate || !info || !state->releaseCatalog || !state->releaseAdmin
        || !DuplicateHandle(GetCurrentProcess(), owner->consoleLock, GetCurrentProcess(), &state->member, 0, FALSE, DUPLICATE_SAME_ACCESS)
        || !acquire(&state->admin, nullptr, BCRYPT_SHA256_ALGORITHM, nullptr, 0)) break;
    DWORD bytes = 0;
    calculate(state->admin, state->member, &bytes, nullptr, 0);
    if (bytes != 32) break;
    state->hash.resize(bytes);
    LARGE_INTEGER zero{};
    if (!SetFilePointerEx(state->member, zero, nullptr, FILE_BEGIN)
        || !calculate(state->admin, state->member, &bytes, state->hash.data(), 0) || bytes != 32) break;
    if (PolicyFault(owner, L"host-catalog")) { SetLastError(ERROR_ACCESS_DENIED); break; }
    state->catalog = enumerate(state->admin, state->hash.data(), bytes, 0, nullptr);
    if (!state->catalog) break;
    owner->systemCheckpoint = 44;
    CATALOG_INFO catalog{}; catalog.cbStruct = sizeof(catalog);
    if (!info(state->catalog, &catalog, 0)) break;
    state->path = catalog.wszCatalogFile;
    const auto prefix = windows + L"\\";
    if (!LocalPath(state->path) || state->path.size() <= prefix.size()
        || _wcsnicmp(state->path.c_str(), prefix.c_str(), prefix.size()) != 0
        || !LockDirectories(state->path, state->directories)) break;
    state->file = CreateFileW(state->path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    if (state->file == INVALID_HANDLE_VALUE) { state->file = nullptr; break; }
    BY_HANDLE_FILE_INFORMATION before{}, after{};
    if (!GetFileInformationByHandle(state->file, &before) || (before.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT))
        || !SameResolvedFile(state->file, state->path)) break;
    const wchar_t* hex = L"0123456789ABCDEF";
    for (BYTE byte : state->hash) { state->tag.push_back(hex[byte >> 4]); state->tag.push_back(hex[byte & 15]); }
    state->memberPath = owner->consolePath;
    state->subject.cbStruct = sizeof(state->subject); state->subject.pcwszCatalogFilePath = state->path.c_str();
    state->subject.pcwszMemberTag = state->tag.c_str(); state->subject.pcwszMemberFilePath = state->memberPath.c_str();
    state->subject.hMemberFile = state->member; state->subject.pbCalculatedFileHash = state->hash.data();
    state->subject.cbCalculatedFileHash = bytes; state->subject.hCatAdmin = state->admin;
    state->trust.cbStruct = sizeof(state->trust); state->trust.dwUIChoice = WTD_UI_NONE;
    state->trust.fdwRevocationChecks = WTD_REVOKE_WHOLECHAIN; state->trust.dwUnionChoice = WTD_CHOICE_CATALOG;
    state->trust.pCatalog = &state->subject; state->trust.dwStateAction = WTD_STATEACTION_VERIFY;
    state->trust.dwProvFlags = WTD_CACHE_ONLY_URL_RETRIEVAL | WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT;
    GUID action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    owner->systemCheckpoint = 45;
    const LONG verified = WinVerifyTrust(reinterpret_cast<HWND>(INVALID_HANDLE_VALUE), &action, &state->trust);
    state->trustOpened = true;
    if (verified != ERROR_SUCCESS) { SetLastError(static_cast<DWORD>(verified)); break; }
    owner->systemCheckpoint = 46;
    auto* provider = WTHelperProvDataFromStateData(state->trust.hWVTStateData);
    auto* signer = provider ? WTHelperGetProvSignerFromChain(provider, 0, FALSE, 0) : nullptr;
    // WinVerifyTrust above validates Authenticode, including its timestamp and
    // cached chain revocation. Microsoft-root policy adds a public-key check;
    // it is not a replacement for that validation and never enables test roots.
    if (!signer || !signer->pChainContext || PolicyFault(owner, L"host-authenticode")) { SetLastError(ERROR_ACCESS_DENIED); break; }
    owner->systemCheckpoint = 47;
    CERT_CHAIN_POLICY_PARA policy{}; policy.cbSize = sizeof(policy);
    CERT_CHAIN_POLICY_STATUS status{}; status.cbSize = sizeof(status);
    if (!CertVerifyCertificateChainPolicy(CERT_CHAIN_POLICY_MICROSOFT_ROOT, signer->pChainContext, &policy, &status)
        || status.dwError != ERROR_SUCCESS || PolicyFault(owner, L"host-root-policy")) { SetLastError(status.dwError ? status.dwError : ERROR_ACCESS_DENIED); break; }
    if (!GetFileInformationByHandle(state->file, &after) || !StableFile(before, after)) break;
    authenticated = true;
  } while (false);
  const DWORD error = GetLastError();
  const bool closed = CloseCatalogState(owner);
  if (!closed) {
    owner->systemCheckpoint = 48; SetLastError(ERROR_ACCESS_DENIED); return false;
  }
  if (!authenticated) SetLastError(error);
  return authenticated;
}
static bool FreezeSystemConsole(Owner* owner) {
  owner->systemCheckpoint = 40;
  wchar_t windows[8192]{}; const UINT length = GetWindowsDirectoryW(windows, 8192);
  if (!length || length >= 8192) return false;
  const std::wstring root(windows, length);
  owner->consolePath = root + L"\\System32\\conhost.exe";
  if (!LocalPath(owner->consolePath) || !LockDirectories(owner->consolePath, owner->consoleDirectories)) return false;
  owner->systemCheckpoint = 41;
  owner->consoleLock = CreateFileW(owner->consolePath.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
  if (owner->consoleLock == INVALID_HANDLE_VALUE) { owner->consoleLock = nullptr; return false; }
  if (!GetFileInformationByHandle(owner->consoleLock, &owner->consoleIdentity) || owner->consoleIdentity.nFileSizeHigh
      || !owner->consoleIdentity.nFileSizeLow || owner->consoleIdentity.nFileSizeLow > 134217728
      || (owner->consoleIdentity.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT))
      || !SameResolvedFile(owner->consoleLock, owner->consolePath)) return false;
  owner->systemCheckpoint = 42;
  if (!HashFile(owner->consoleLock, owner->consoleIdentity.nFileSizeLow, owner->consoleDigest)
      || !AuthenticateSystemCatalog(owner, root)) return false;
  owner->systemCheckpoint = 49;
  owner->consoleAuthenticated = true;
#ifdef SA_OWNER_TEST
  if (PolicyFault(owner, L"host-content")) owner->consoleIdentity.nFileIndexLow ^= 1;
#endif
  if (!ConsoleCurrent(owner)) { SetLastError(ERROR_ACCESS_DENIED); return false; }
  return true;
}
static napi_value CheckRuntimeFile(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  return NativeBool(env, RuntimeFileCurrent(TaggedRuntimeFile(env, self)));
}
static napi_value CloseRuntimeFile(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  RuntimeFile* file = TaggedRuntimeFile(env, self);
  return NativeBool(env, file && RuntimeFileClose(file));
}
static napi_value SignatureRuntimeFile(napi_env env, napi_callback_info info) {
  size_t argc = 2; napi_value args[2]{}, self{}; std::wstring signer;
  if (napi_get_cb_info(env, info, &argc, args, &self, nullptr) != napi_ok || argc != 1
      || !String(env, args[0], signer, 64) || !HexDigest(signer)) return NativeBool(env, false);
  RuntimeFile* file = TaggedRuntimeFile(env, self);
  if (!RuntimeFileCurrent(file)) return NativeBool(env, false);
  GUID action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
  WINTRUST_FILE_INFO subject{}; subject.cbStruct = sizeof(subject); subject.pcwszFilePath = file->path.c_str(); subject.hFile = file->file;
  WINTRUST_DATA trust{}; trust.cbStruct = sizeof(trust); trust.dwUIChoice = WTD_UI_NONE;
  trust.fdwRevocationChecks = WTD_REVOKE_WHOLECHAIN; trust.dwUnionChoice = WTD_CHOICE_FILE; trust.pFile = &subject;
  trust.dwStateAction = WTD_STATEACTION_VERIFY;
  trust.dwProvFlags = WTD_CACHE_ONLY_URL_RETRIEVAL | WTD_REVOCATION_CHECK_CHAIN_EXCLUDE_ROOT;
  const LONG status = WinVerifyTrust(reinterpret_cast<HWND>(INVALID_HANDLE_VALUE), &action, &trust);
  bool success = false;
  if (status == ERROR_SUCCESS) {
    auto* provider = WTHelperProvDataFromStateData(trust.hWVTStateData);
    auto* chain = provider ? WTHelperGetProvSignerFromChain(provider, 0, FALSE, 0) : nullptr;
    if (chain && chain->csCertChain > 0 && chain->pasCertChain[0].pCert) {
      BYTE digest[32]{}; DWORD bytes = sizeof(digest);
      if (CertGetCertificateContextProperty(chain->pasCertChain[0].pCert, CERT_SHA256_HASH_PROP_ID, digest, &bytes) && bytes == sizeof(digest)) {
        const wchar_t* hex = L"0123456789abcdef"; std::wstring actual;
        for (BYTE b : digest) { actual.push_back(hex[b >> 4]); actual.push_back(hex[b & 15]); }
        success = actual == signer;
      }
    }
  }
  trust.dwStateAction = WTD_STATEACTION_CLOSE;
  if (WinVerifyTrust(reinterpret_cast<HWND>(INVALID_HANDLE_VALUE), &action, &trust) != ERROR_SUCCESS) success = false;
  return NativeBool(env, success && RuntimeFileCurrent(file));
}
static napi_value VerifyRuntimeFile(napi_env env, napi_callback_info info) {
  size_t argc = 5; napi_value args[5]{}; std::wstring root, relative, digest;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 4
      || !String(env, args[1], root, 8192) || !LocalPath(root)
      || !String(env, args[2], relative, 8192) || !String(env, args[3], digest, 64)) return NativeBool(env, false);
  RuntimeFile* file = TaggedRuntimeFile(env, args[0]);
  return NativeBool(env, file && file->root == root && file->relative == relative && file->digest == digest && RuntimeFileCurrent(file));
}
static napi_value PinRuntimeFile(napi_env env, napi_callback_info info) {
  size_t argc = 5; napi_value args[5]{}; std::wstring root, relative, digest; double size = 0;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 4
      || !String(env, args[0], root, 8192) || !LocalPath(root)
      || !String(env, args[1], relative, 8192) || relative.empty() || relative[0] == L'/' || relative[0] == L'\\'
      || relative.find(L'\\') != std::wstring::npos || relative.find(L':') != std::wstring::npos
      || !String(env, args[2], digest, 64) || !HexDigest(digest)
      || napi_get_value_double(env, args[3], &size) != napi_ok || !(size > 0 && size <= 268435456)
      || static_cast<double>(static_cast<DWORD>(size)) != size) {
    napi_throw_error(env, nullptr, "Runtime installation unavailable"); return nullptr;
  }
  unsigned current = runtimeFileCount.load(); bool reserved = false;
  while (current < 512) if (runtimeFileCount.compare_exchange_weak(current, current + 1)) { reserved = true; break; }
  if (!reserved) { napi_throw_error(env, nullptr, "Runtime installation unavailable"); return nullptr; }
  auto* file = new RuntimeFile(); file->counted = true; file->root = root; file->relative = relative; file->digest = digest;
  file->path = root + L"\\" + relative;
  bool success = false;
  do {
    if (!LocalPath(file->path) || !LockDirectories(file->path, file->directories)) break;
    file->file = CreateFileW(file->path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING,
      FILE_FLAG_OPEN_REPARSE_POINT | FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
    if (file->file == INVALID_HANDLE_VALUE) { file->file = nullptr; break; }
    if (!GetFileInformationByHandle(file->file, &file->identity)
        || file->identity.dwFileAttributes & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY)
        || file->identity.nNumberOfLinks != 1 || file->identity.nFileSizeHigh || file->identity.nFileSizeLow != static_cast<DWORD>(size)) break;
    std::wstring actual;
    if (!HashFile(file->file, static_cast<DWORD>(size), actual) || actual != digest || !RuntimeFileCurrent(file)) break;
    success = true;
  } while (false);
  if (!success) {
    RuntimeFileClose(file); delete file;
    napi_throw_error(env, nullptr, "Runtime installation unavailable"); return nullptr;
  }
  napi_value result{};
  napi_property_descriptor methods[] = {
    {"check", nullptr, CheckRuntimeFile, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"close", nullptr, CloseRuntimeFile, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"verifySignature", nullptr, SignatureRuntimeFile, nullptr, nullptr, nullptr, napi_default, nullptr}
  };
  if (napi_create_object(env, &result) != napi_ok
      || napi_define_properties(env, result, sizeof(methods) / sizeof(methods[0]), methods) != napi_ok
      || napi_type_tag_object(env, result, &runtimeFileTag) != napi_ok
      || napi_wrap(env, result, file, FinalizeRuntimeFile, nullptr, nullptr) != napi_ok) {
    RuntimeFileClose(file); delete file; napi_throw_error(env, nullptr, "Runtime installation unavailable"); return nullptr;
  }
  return result;
}

// Small Git identity files use the same no-write/no-delete sharing and
// ancestor custody as installation files. Read only after custody is held.
static const napi_type_tag baselineFileTag = {0x74e205851e3549a2ULL, static_cast<uint64_t>(reinterpret_cast<uintptr_t>(&runtimeFileCount))};
static RuntimeFile* TaggedBaselineFile(napi_env env, napi_value value) {
  bool tagged = false; RuntimeFile* file = nullptr;
  if (napi_check_object_type_tag(env, value, &baselineFileTag, &tagged) != napi_ok || !tagged
      || napi_unwrap(env, value, reinterpret_cast<void**>(&file)) != napi_ok) return nullptr;
  return file;
}
static napi_value CheckBaselineFile(napi_env env, napi_callback_info info) {
  napi_value self{}; size_t argc = 0;
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  auto* file = TaggedBaselineFile(env, self);
  return NativeBool(env, RuntimeFileCurrent(file) && SameResolvedFile(file->file, file->path));
}
static napi_value CloseBaselineFile(napi_env env, napi_callback_info info) {
  napi_value self{}; size_t argc = 0;
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  auto* file = TaggedBaselineFile(env, self);
  return NativeBool(env, file && RuntimeFileClose(file));
}
static napi_value ReadBaselineFile(napi_env env, napi_callback_info info) {
  napi_value self{}, result{}; size_t argc = 0; LARGE_INTEGER beginning{};
  RuntimeFile* file = nullptr; DWORD count = 0; BYTE bytes[8192]{};
  const bool success = napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) == napi_ok
    && (file = TaggedBaselineFile(env, self)) && RuntimeFileCurrent(file)
    && SameResolvedFile(file->file, file->path) && file->identity.nFileSizeLow <= sizeof(bytes)
    && SetFilePointerEx(file->file, beginning, nullptr, FILE_BEGIN)
    && ReadFile(file->file, bytes, file->identity.nFileSizeLow, &count, nullptr)
    && count == file->identity.nFileSizeLow && RuntimeFileCurrent(file)
    && napi_create_buffer_copy(env, count, bytes, nullptr, &result) == napi_ok;
  SecureZeroMemory(bytes, sizeof(bytes));
  if (!success) { napi_throw_error(env, nullptr, "PROTECTED_BASELINE_UNAVAILABLE"); return nullptr; }
  return result;
}
static napi_value PinBaselineFile(napi_env env, napi_callback_info info) {
  size_t argc = 2; napi_value args[2]{}; std::wstring path;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 1
      || !String(env, args[0], path, 8192) || !LocalPath(path)) {
    napi_throw_error(env, nullptr, "PROTECTED_BASELINE_UNAVAILABLE"); return nullptr;
  }
  unsigned current = runtimeFileCount.load(); bool reserved = false;
  while (current < 512) if (runtimeFileCount.compare_exchange_weak(current, current + 1)) { reserved = true; break; }
  if (!reserved) { napi_throw_error(env, nullptr, "PROTECTED_BASELINE_UNAVAILABLE"); return nullptr; }
  auto* file = new RuntimeFile(); file->counted = true; file->path = path;
  bool success = LockDirectories(path, file->directories);
  if (success) {
    file->file = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING,
      FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    if (file->file == INVALID_HANDLE_VALUE) { file->file = nullptr; success = false; }
  }
  if (success) success = GetFileInformationByHandle(file->file, &file->identity)
    && !(file->identity.dwFileAttributes & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY))
    && file->identity.nNumberOfLinks == 1 && !file->identity.nFileSizeHigh && file->identity.nFileSizeLow <= 8192
    && SameResolvedFile(file->file, path) && RuntimeFileCurrent(file);
  napi_value result{};
  napi_property_descriptor properties[] = {
    {"check", nullptr, CheckBaselineFile, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"read", nullptr, ReadBaselineFile, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"close", nullptr, CloseBaselineFile, nullptr, nullptr, nullptr, napi_default, nullptr}
  };
  if (success) success = napi_create_object(env, &result) == napi_ok
    && napi_define_properties(env, result, sizeof(properties) / sizeof(properties[0]), properties) == napi_ok
    && napi_type_tag_object(env, result, &baselineFileTag) == napi_ok
    && napi_wrap(env, result, file, FinalizeRuntimeFile, nullptr, nullptr) == napi_ok;
  if (!success) {
    RuntimeFileClose(file); delete file;
    napi_throw_error(env, nullptr, "PROTECTED_BASELINE_UNAVAILABLE"); return nullptr;
  }
  return result;
}


static bool ConfinedResourcesClosed(Owner* owner) {
  if (owner->job || owner->process || owner->input || owner->output || owner->imageLock
      || owner->profileCreated || owner->reading.load() || owner->writing.load()
      || owner->consoleLock || owner->catalogState || owner->broker || !owner->brokerEvents.empty()
      || owner->brokerReading.load() || owner->brokerWriting.load()) return false;
  for (HANDLE handle : owner->directoryLocks) if (handle) return false;
  for (HANDLE handle : owner->consoleDirectories) if (handle) return false;
  return true;
}
static napi_value RetainedCleanup(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  Owner* owner = TaggedOwner(env, self);
  if (!owner || !owner->stopping.load()) return NativeBool(env, false);
  ReleaseConfined(owner);
  return NativeBool(env, ConfinedResourcesClosed(owner));
}
static napi_value ConfinedFailure(napi_env env, Owner* owner, DWORD stage, DWORD code) {
  owner->stopping.store(true);
  ReleaseConfined(owner);
  const bool complete = ConfinedResourcesClosed(owner);
  std::string message = "Confined owner unavailable stage=" + std::to_string(stage) + " code=" + std::to_string(code);
  if (!complete) message += " cleanup=INCOMPLETE profile=" + std::string(owner->profileName.begin(), owner->profileName.end());
  napi_value text{}, error{};
  if (napi_create_string_utf8(env, message.c_str(), NAPI_AUTO_LENGTH, &text) != napi_ok
      || napi_create_error(env, nullptr, text, &error) != napi_ok) {
    delete owner; napi_throw_error(env, nullptr, "Confined owner cleanup incomplete"); return nullptr;
  }
  if (!complete) {
    napi_value retained{}, name{}; bool wrapped = false;
    if (napi_create_object(env, &retained) == napi_ok
        && napi_type_tag_object(env, retained, &ownerTypeTag) == napi_ok
        && napi_wrap(env, retained, owner, Finalize, nullptr, nullptr) == napi_ok) {
      wrapped = true;
      napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(owner->profileName.c_str()), owner->profileName.size(), &name);
      napi_property_descriptor methods[] = {
        {"cleanup", nullptr, RetainedCleanup, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"profileName", nullptr, nullptr, nullptr, nullptr, name, napi_default, nullptr}
      };
      napi_define_properties(env, retained, sizeof(methods) / sizeof(methods[0]), methods);
      napi_property_descriptor receipt = {"retainedOwner", nullptr, nullptr, nullptr, nullptr, retained, napi_default, nullptr};
      napi_define_properties(env, error, 1, &receipt);
    }
    if (!wrapped) delete owner;
  } else delete owner;
  napi_throw(env, error);
  return nullptr;
}

static napi_value StartConfinedCore(napi_env env, napi_callback_info info, bool broker) {
  size_t argc = 5; napi_value args[5]{}; std::wstring source, root, attempt, fault;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok
#ifdef SA_OWNER_TEST
      || (argc != 3 && argc != 4) || (argc == 4 && !String(env, args[3], fault, 32))
      || (argc == 4 && fault != L"profile" && fault != L"directory" && fault != L"job" && fault != L"token"
        && fault != L"resume" && fault != L"cleanup" && fault != L"close-cleanup" && fault != L"plain-container"
        && fault != L"startup-cleanup" && fault != L"replace-root" && fault != L"replace-scratch" && fault != L"image-race"
        && fault != L"zero-capabilities" && fault != L"wrong-capability" && fault != L"host-catalog"
        && fault != L"host-authenticode" && fault != L"host-root-policy" && fault != L"host-trust-close"
        && fault != L"host-context-close" && fault != L"host-content" && fault != L"unregistered-child" && fault != L"image-pin")
#else
      || argc != 3
#endif
      || !String(env, args[0], source, 8192) || !LocalPath(source)
      || !String(env, args[1], root, 8192) || !LocalPath(root)
      || !String(env, args[2], attempt, 128) || attempt.empty()
      || attempt.find_first_not_of(L"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-") != std::wstring::npos
      || !ReserveOwner()) { napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr; }
  Owner* owner = new Owner(); owner->confined = true; owner->rootPath = root; owner->attemptIdentity = attempt;
#ifdef SA_OWNER_TEST
  owner->cleanupFailures = fault == L"cleanup" ? 1 : (fault == L"startup-cleanup" ? 2 : 0);
  owner->closeFailures = fault == L"close-cleanup" ? 1 : 0;
  owner->alterImageForTest = fault == L"image-race";
  owner->failImagePinForTest = fault == L"image-pin";
  owner->catalogTrustCloseFailures = fault == L"host-trust-close" ? 3 : 0;
  owner->catalogContextCloseFailures = fault == L"host-context-close" ? 3 : 0;
  owner->policyFault = fault;
#endif
  owner->scratchPath = root + L"\\scratch"; owner->imagePath = root + L"\\probe.exe";
  HANDLE childIn = nullptr, childOut = nullptr, childError = nullptr;
  LPPROC_THREAD_ATTRIBUTE_LIST attributes = nullptr; bool attributesReady = false;
  PSECURITY_DESCRIPTOR readSecurity = nullptr, writeSecurity = nullptr;
  PROCESS_INFORMATION process{}; DWORD stage = 0, error = 0; bool success = false;
  do {
    stage = 1;
    if (!NamedCapabilitySid(L"registryRead", owner->registryReadSid)) break;
    if (!LockDirectories(root, owner->directoryLocks)) break;
    BYTE random[16]{};
    if (BCryptGenRandom(nullptr, random, sizeof(random), BCRYPT_USE_SYSTEM_PREFERRED_RNG) < 0) break;
    const wchar_t* hex = L"0123456789abcdef";
    owner->profileName = L"SuperAssistant.Test.";
    for (BYTE b : random) { owner->profileName.push_back(hex[b >> 4]); owner->profileName.push_back(hex[b & 15]); }
    stage = 2;
    if (fault == L"profile") { SetLastError(ERROR_ACCESS_DENIED); break; }
    HRESULT hr = CreateAppContainerProfile(owner->profileName.c_str(), L"Super Assistant disposable test", L"Owned bounded test identity",
      nullptr, 0, &owner->packageSid);
    if (FAILED(hr)) { error = static_cast<DWORD>(hr); break; }
    owner->profileCreated = true;
    if (broker) owner->brokerName = L"\\\\.\\pipe\\LOCAL\\SuperAssistant.Broker." + owner->profileName.substr(owner->profileName.size() - 32);
#ifdef SA_OWNER_TEST
    if (fault == L"startup-cleanup") lastCreatedTestProfile = owner->profileName;
#endif
    stage = 3;
    if (!OwnSecurity(owner->packageSid, false, &readSecurity) || !OwnSecurity(owner->packageSid, true, &writeSecurity)) break;
    if (!CreateOwnedDirectory(owner, root, readSecurity)) break;
#ifdef SA_OWNER_TEST
    if (fault == L"replace-root" && MoveFileW(root.c_str(), (root + L"-created").c_str())) MoveFileW((root + L"-substitute").c_str(), root.c_str());
#endif
    if (fault == L"directory") { SetLastError(ERROR_ACCESS_DENIED); break; }
    if (!CreateOwnedDirectory(owner, owner->scratchPath, writeSecurity)) break;
#ifdef SA_OWNER_TEST
    if (fault == L"replace-scratch" && MoveFileW(owner->scratchPath.c_str(), (owner->scratchPath + L"-created").c_str()))
      MoveFileW((root + L"-scratch-substitute").c_str(), owner->scratchPath.c_str());
#endif
    if (!CopyImage(source, owner, readSecurity, stage)) break;
    stage = 4;
    if (fault == L"job" || fault == L"startup-cleanup") { SetLastError(ERROR_ACCESS_DENIED); break; }
    if (!FreezeSystemConsole(owner)) { stage = owner->systemCheckpoint; break; }
    owner->job = CreateJobObjectW(nullptr, nullptr);
    if (!owner->job) break;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
    limits.BasicLimitInformation.ActiveProcessLimit = 64;
    if (!SetInformationJobObject(owner->job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) break;
    SIZE_T bytes = 0;
    InitializeProcThreadAttributeList(nullptr, 4, 0, &bytes);
    if (!bytes || bytes > 1048576) break;
    attributes = static_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(HeapAlloc(GetProcessHeap(), 0, bytes));
    if (!attributes || !InitializeProcThreadAttributeList(attributes, 4, 0, &bytes)) break;
    attributesReady = true;
    SECURITY_CAPABILITIES capabilities{}; capabilities.AppContainerSid = owner->packageSid;
    SID_AND_ATTRIBUTES registryCapability{owner->registryReadSid.data(), SE_GROUP_ENABLED};
    capabilities.Capabilities = &registryCapability; capabilities.CapabilityCount = 1;
#ifdef SA_OWNER_TEST
    std::vector<BYTE> wrongCapability;
    if (fault == L"zero-capabilities") { capabilities.Capabilities = nullptr; capabilities.CapabilityCount = 0; }
    if (fault == L"wrong-capability") {
      if (!NamedCapabilitySid(L"SuperAssistant.UnusedNegativeCapability", wrongCapability)) break;
      registryCapability.Sid = wrongCapability.data();
    }
#endif
    DWORD lpacPolicy = fault == L"plain-container" ? 0 : PROCESS_CREATION_ALL_APPLICATION_PACKAGES_OPT_OUT;
    if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, &owner->job, sizeof(owner->job), nullptr, nullptr)
        || !UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &capabilities, sizeof(capabilities), nullptr, nullptr)
        || !UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_ALL_APPLICATION_PACKAGES_POLICY, &lpacPolicy, sizeof(lpacPolicy), nullptr, nullptr)) break;
    SECURITY_ATTRIBUTES pipeSecurity{sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
    if (!CreatePipe(&childIn, &owner->input, &pipeSecurity, 0) || !CreatePipe(&owner->output, &childOut, &pipeSecurity, 0)) break;
    childError = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &pipeSecurity, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (childError == INVALID_HANDLE_VALUE || !SetHandleInformation(owner->input, HANDLE_FLAG_INHERIT, 0)
        || !SetHandleInformation(owner->output, HANDLE_FLAG_INHERIT, 0)) break;
    HANDLE inherited[] = {childIn, childOut, childError};
    if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, inherited, sizeof(inherited), nullptr, nullptr)) break;
    STARTUPINFOEXW startup{};
    startup.StartupInfo.cb = sizeof(startup); startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = childIn; startup.StartupInfo.hStdOutput = childOut; startup.StartupInfo.hStdError = childError;
    startup.lpAttributeList = attributes;
    wchar_t windows[8192]{}; const UINT length = GetWindowsDirectoryW(windows, 8192);
    if (!length || length >= 8192) break;
    LPWSTR packageText = nullptr, profileFolder = nullptr;
    if (!ConvertSidToStringSidW(owner->packageSid, &packageText)) break;
    const HRESULT folderResult = GetAppContainerFolderPath(packageText, &profileFolder);
    LocalFree(packageText);
    if (FAILED(folderResult)) { error = static_cast<DWORD>(folderResult); break; }
    std::wstring environment = L"LOCALAPPDATA=" + std::wstring(profileFolder); environment.push_back(0);
    CoTaskMemFree(profileFolder);
    environment += L"SystemRoot=" + std::wstring(windows); environment.push_back(0);
    for (const auto& item : {L"TEMP=" + owner->scratchPath, L"TMP=" + owner->scratchPath}) { environment += item; environment.push_back(0); }
    environment.push_back(0);
    auto command = Quote(owner->imagePath);
    if (broker) command += L" " + Quote(owner->brokerName);
    command.push_back(0);
    stage = 5;
    if (!CreateProcessW(owner->imagePath.c_str(), command.data(), nullptr, nullptr, TRUE,
        CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
        environment.data(), owner->scratchPath.c_str(), &startup.StartupInfo, &process)) break;
    owner->process = process.hProcess; process.hProcess = nullptr; owner->launched = true;
    if (broker && !CreateBroker(owner)) { stage = 71; break; }
#ifdef SA_OWNER_TEST
    if (fault == L"unregistered-child") {
      stage = 7;
      const std::wstring unknown = root + L"\\unregistered.exe";
      if (!CopyFileW(owner->imagePath.c_str(), unknown.c_str(), TRUE)) break;
      auto extraCommand = Quote(unknown) + L" --child"; extraCommand.push_back(0);
      PROCESS_INFORMATION extra{};
      if (!CreateProcessW(unknown.c_str(), extraCommand.data(), nullptr, nullptr, TRUE,
          CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
          environment.data(), owner->scratchPath.c_str(), &startup.StartupInfo, &extra)) break;
      Close(extra.hThread); Close(extra.hProcess);
    }
#endif
    Close(childIn); Close(childOut); Close(childError);
    stage = 6;
    if (fault == L"token" || fault == L"resume") { SetLastError(ERROR_ACCESS_DENIED); break; }
    if (!ConfinedCurrent(owner)) { stage = owner->checkCheckpoint; error = GetLastError(); break; }
    if (ResumeThread(process.hThread) == DWORD(-1)) break;
    success = true;
  } while (false);
  if (!error) error = GetLastError();
  Close(childIn); Close(childOut); Close(childError); Close(process.hThread); Close(process.hProcess);
  if (attributesReady) DeleteProcThreadAttributeList(attributes);
  if (attributes) HeapFree(GetProcessHeap(), 0, attributes);
  if (readSecurity) LocalFree(readSecurity);
  if (writeSecurity) LocalFree(writeSecurity);
  if (!success) {
    return ConfinedFailure(env, owner, stage, error);
  }
  napi_value result{};
  napi_property_descriptor properties[] = {
    { "write", nullptr, Write, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "read", nullptr, Read, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "stop", nullptr, Stop, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "inspect", nullptr, InspectConfined, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "cleanup", nullptr, CleanupConfined, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerRead", nullptr, BrokerRead, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerWrite", nullptr, BrokerWrite, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerClose", nullptr, BrokerClose, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerStatus", nullptr, BrokerStatus, nullptr, nullptr, nullptr, napi_default, nullptr }
#ifdef SA_OWNER_TEST
    ,{ "brokerTestEndpoint", nullptr, BrokerTestEndpoint, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerTestWaitExit", nullptr, BrokerTestWaitExit, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "brokerTestWaitRead", nullptr, BrokerTestWaitRead, nullptr, nullptr, nullptr, napi_default, nullptr }
#endif
  };
  if (napi_create_object(env, &result) != napi_ok
      || napi_define_properties(env, result, sizeof(properties) / sizeof(properties[0]), properties) != napi_ok
      || napi_type_tag_object(env, result, &ownerTypeTag) != napi_ok
      || napi_wrap(env, result, owner, Finalize, nullptr, nullptr) != napi_ok) {
    delete owner; napi_throw_error(env, nullptr, "Confined owner unavailable"); return nullptr;
  }
  return result;
}

// Main-only synchronous file primitive. Grant and fence are checked by the
// authority's immediate transaction; this capsule supplies OS identity custody.
static const napi_type_tag effectRootTag = {0x8c313bccdef9414aULL, static_cast<uint64_t>(reinterpret_cast<uintptr_t>(&ownerCount))};
struct EffectRoot {
  Owner* owner = nullptr;
  napi_ref ownerRef = nullptr;
  HANDLE root = nullptr;
  std::vector<HANDLE> directories, retained;
  BY_HANDLE_FILE_INFORMATION identity{};
  std::wstring path;
  bool uncertain = false;
#ifdef SA_OWNER_TEST
  bool closeFault = false;
  bool delayMutation = false;
#endif
};
static EffectRoot* TaggedEffectRoot(napi_env env, napi_value value) {
  bool tagged = false; EffectRoot* root = nullptr;
  if (napi_check_object_type_tag(env, value, &effectRootTag, &tagged) != napi_ok || !tagged
      || napi_unwrap(env, value, reinterpret_cast<void**>(&root)) != napi_ok) return nullptr;
  return root;
}
static bool EffectRootClose(EffectRoot* root) {
#ifdef SA_OWNER_TEST
  if (root->closeFault) { root->closeFault = false; root->uncertain = true; SetLastError(ERROR_ACCESS_DENIED); return false; }
#endif
  bool complete = true;
  for (HANDLE& file : root->retained) if (file && !CloseChecked(file)) complete = false;
  if (root->root && !CloseChecked(root->root)) complete = false;
  for (HANDLE& directory : root->directories) if (directory && !CloseChecked(directory)) complete = false;
  return complete && !root->uncertain;
}
static void FinalizeEffectRoot(napi_env env, void* value, void*) {
  auto* root = static_cast<EffectRoot*>(value);
  EffectRootClose(root);
  if (root->ownerRef) napi_delete_reference(env, root->ownerRef);
  delete root;
}
static bool EffectRootCurrent(EffectRoot* root) {
  BY_HANDLE_FILE_INFORMATION current{};
  return root && !root->uncertain && root->root && BrokerPeerCurrent(root->owner)
    && GetFileInformationByHandle(root->root, &current)
    && (current.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && !(current.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)
    && current.dwVolumeSerialNumber == root->identity.dwVolumeSerialNumber
    && current.nFileIndexHigh == root->identity.nFileIndexHigh && current.nFileIndexLow == root->identity.nFileIndexLow
    && SameResolvedFile(root->root, root->path);
}
static napi_value EffectCheck(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  return NativeBool(env, EffectRootCurrent(TaggedEffectRoot(env, self)));
}
static napi_value EffectClose(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  EffectRoot* root = TaggedEffectRoot(env, self);
  return NativeBool(env, root && EffectRootClose(root));
}
#ifdef SA_OWNER_TEST
static napi_value EffectCloseFaultForTest(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  EffectRoot* root = TaggedEffectRoot(env, self);
  if (!EffectRootCurrent(root)) return NativeBool(env, false);
  root->closeFault = true; return NativeBool(env, true);
}
static napi_value EffectDelayForTest(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  EffectRoot* root = TaggedEffectRoot(env, self);
  if (!EffectRootCurrent(root)) return NativeBool(env, false);
  root->delayMutation = true; return NativeBool(env, true);
}
static napi_value EffectHeldForTest(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return NativeBool(env, false);
  EffectRoot* root = TaggedEffectRoot(env, self);
  bool held = root && root->root;
  if (root) {
    for (HANDLE handle : root->retained) if (handle) held = true;
    for (HANDLE handle : root->directories) if (handle) held = true;
  }
  return NativeBool(env, held);
}
static napi_value EffectGitShortNameForTest(napi_env env, napi_callback_info info) {
  size_t argc = 0; napi_value self{};
  if (napi_get_cb_info(env, info, &argc, nullptr, &self, nullptr) != napi_ok) return nullptr;
  EffectRoot* root = TaggedEffectRoot(env, self); wchar_t path[8192]{};
  const DWORD length = root && EffectRootCurrent(root) ? GetShortPathNameW((root->path + L"\\.git").c_str(), path, 8192) : 0;
  if (!length || length >= 8192) { napi_throw_error(env, nullptr, "Owned metadata alias unavailable"); return nullptr; }
  const std::wstring full(path, length), leaf = full.substr(full.find_last_of(L'\\') + 1);
  napi_value result{}; napi_create_string_utf16(env, reinterpret_cast<const char16_t*>(leaf.c_str()), leaf.size(), &result);
  return result;
}
#endif
static bool EffectParts(const std::wstring& relative, std::vector<std::wstring>& parts) {
  if (relative.empty() || relative.size() > 2048 || relative.find_first_of(L"\\:*?\"<>|") != std::wstring::npos) return false;
  size_t begin = 0;
  while (begin <= relative.size()) {
    size_t end = relative.find(L'/', begin); if (end == std::wstring::npos) end = relative.size();
    const auto part = relative.substr(begin, end - begin);
    if (part.empty() || part == L"." || part == L".." || part.back() == L'.' || part.back() == L' '
        || _wcsicmp(part.c_str(), L".git") == 0) return false;
    for (wchar_t c : part) if (c < 32 || c == 127) return false;
    const auto base = part.substr(0, part.find(L'.'));
    if (_wcsicmp(base.c_str(), L"CON") == 0 || _wcsicmp(base.c_str(), L"PRN") == 0
        || _wcsicmp(base.c_str(), L"AUX") == 0 || _wcsicmp(base.c_str(), L"NUL") == 0
        || _wcsicmp(base.c_str(), L"CONIN$") == 0 || _wcsicmp(base.c_str(), L"CONOUT$") == 0
        || _wcsicmp(base.c_str(), L"CLOCK$") == 0
        || (base.size() == 4 && (_wcsnicmp(base.c_str(), L"COM", 3) == 0 || _wcsnicmp(base.c_str(), L"LPT", 3) == 0)
          && ((base[3] >= L'0' && base[3] <= L'9') || base[3] == 0xb9 || base[3] == 0xb2 || base[3] == 0xb3))) return false;
    parts.push_back(part); if (parts.size() > 32) return false;
    if (end == relative.size()) return true;
    begin = end + 1;
  }
  return false;
}
static napi_value EffectWrite(napi_env env, napi_callback_info info) {
  LARGE_INTEGER entered{}, frequency{};
  const bool timer = QueryPerformanceCounter(&entered) && QueryPerformanceFrequency(&frequency) && frequency.QuadPart > 0;
  size_t argc = 4, size = 0; napi_value args[4]{}, self{}; std::wstring relative; bool buffer = false; void* data = nullptr;
  double remainingMs = 5000;
  EffectRoot* root = nullptr; std::vector<std::wstring> parts;
  if (!timer || napi_get_cb_info(env, info, &argc, args, &self, nullptr) != napi_ok || (argc != 2 && argc != 3)
      || (argc == 3 && (napi_get_value_double(env, args[2], &remainingMs) != napi_ok || !(remainingMs >= 1 && remainingMs <= 5000)))
      || !(root = TaggedEffectRoot(env, self)) || !EffectRootCurrent(root)
      || !String(env, args[0], relative, 2048) || !EffectParts(relative, parts)
      || napi_is_buffer(env, args[1], &buffer) != napi_ok || !buffer
      || napi_get_buffer_info(env, args[1], &data, &size) != napi_ok || size > 1048576) {
    napi_throw_error(env, nullptr, "PROTECTED_EFFECT_DENIED"); return nullptr;
  }
  const auto create = reinterpret_cast<decltype(&NtCreateFile)>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtCreateFile"));
  const auto withinWindow = [&]() {
    LARGE_INTEGER now{};
    return QueryPerformanceCounter(&now) && now.QuadPart >= entered.QuadPart
      && static_cast<long double>(now.QuadPart - entered.QuadPart) * 1000 / frequency.QuadPart < remainingMs;
  };
#ifdef SA_OWNER_TEST
  if (root->delayMutation) { root->delayMutation = false; Sleep(25); }
#endif
  std::vector<HANDLE> opened; HANDLE parent = root->root; bool success = false, mutated = false;
  if (create) do {
    bool valid = true; std::wstring expected = root->path;
    for (size_t index = 0; index < parts.size(); ++index) {
      const bool leaf = index + 1 == parts.size(); const auto& part = parts[index];
      if (!withinWindow()) { valid = false; break; }
      expected += L"\\" + part;
      UNICODE_STRING name{}; name.Buffer = const_cast<PWSTR>(part.c_str());
      name.Length = static_cast<USHORT>(part.size() * sizeof(wchar_t)); name.MaximumLength = name.Length;
      OBJECT_ATTRIBUTES attributes{}; attributes.Length = sizeof(attributes); attributes.RootDirectory = parent;
      attributes.ObjectName = &name; attributes.Attributes = OBJ_CASE_INSENSITIVE;
      IO_STATUS_BLOCK status{}; HANDLE file = nullptr;
      const ACCESS_MASK access = FILE_READ_ATTRIBUTES | SYNCHRONIZE | (leaf ? FILE_WRITE_DATA : FILE_LIST_DIRECTORY | FILE_TRAVERSE);
      const NTSTATUS result = create(&file, access, &attributes, &status, nullptr, FILE_ATTRIBUTE_NORMAL,
        leaf ? FILE_SHARE_READ : FILE_SHARE_READ | FILE_SHARE_WRITE, leaf ? FILE_OPEN_IF : FILE_OPEN,
        FILE_OPEN_REPARSE_POINT | FILE_SYNCHRONOUS_IO_NONALERT | (leaf ? FILE_NON_DIRECTORY_FILE : FILE_DIRECTORY_FILE), nullptr, 0);
      if (result < 0) { valid = false; break; }
      opened.push_back(file); if (leaf && status.Information == FILE_CREATED) mutated = true;
      BY_HANDLE_FILE_INFORMATION identity{};
      if (!GetFileInformationByHandle(file, &identity) || !SameResolvedFile(file, expected) || (identity.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)
          || (leaf ? ((identity.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || identity.nNumberOfLinks != 1)
                   : !(identity.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY))) { valid = false; break; }
      parent = file;
    }
    if (!valid || opened.size() != parts.size() || !EffectRootCurrent(root) || !withinWindow()) break;
    LARGE_INTEGER zero{};
    if (!SetFilePointerEx(parent, zero, nullptr, FILE_BEGIN)) break;
    mutated = true;
    if (!SetEndOfFile(parent)) break;
    size_t offset = 0;
    while (offset < size && withinWindow()) {
      const DWORD count = static_cast<DWORD>((size - offset) > 65536 ? 65536 : size - offset); DWORD actual = 0;
      if (!WriteFile(parent, static_cast<const BYTE*>(data) + offset, count, &actual, nullptr) || !actual) break;
      offset += actual;
    }
    success = offset == size && FlushFileBuffers(parent);
  } while (false);
  for (HANDLE& file : opened) if (!CloseChecked(file)) { root->retained.push_back(file); root->uncertain = true; success = false; }
  if (!success) {
    if (mutated) root->uncertain = true;
    napi_throw_error(env, nullptr, root->uncertain ? "PROTECTED_EFFECT_UNKNOWN" : "PROTECTED_EFFECT_DENIED"); return nullptr;
  }
  napi_value result{}; napi_get_undefined(env, &result); return result;
}
static napi_value PinEffectRoot(napi_env env, napi_callback_info info) {
  size_t argc = 4; napi_value args[4]{}; std::wstring attempt, path; Owner* owner = nullptr;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 3
      || !(owner = TaggedOwner(env, args[0])) || owner->effectRootPinned
      || !String(env, args[1], attempt, 128) || attempt != owner->attemptIdentity || !BrokerPeerCurrent(owner)
      || !String(env, args[2], path, 8192) || !LocalPath(path)) {
    napi_throw_error(env, nullptr, "PROTECTED_EFFECT_DENIED"); return nullptr;
  }
  auto* root = new EffectRoot(); root->owner = owner; root->path = path;
  bool success = LockDirectories(path, root->directories);
  if (success) {
    root->root = CreateFileW(path.c_str(), FILE_LIST_DIRECTORY | FILE_TRAVERSE | FILE_READ_ATTRIBUTES | SYNCHRONIZE,
      FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    if (root->root == INVALID_HANDLE_VALUE) { root->root = nullptr; success = false; }
  }
  if (success) success = GetFileInformationByHandle(root->root, &root->identity) && EffectRootCurrent(root);
  napi_value result{};
  napi_property_descriptor properties[] = {
    { "write", nullptr, EffectWrite, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "check", nullptr, EffectCheck, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "close", nullptr, EffectClose, nullptr, nullptr, nullptr, napi_default, nullptr }
#ifdef SA_OWNER_TEST
    ,{ "gitShortNameForTest", nullptr, EffectGitShortNameForTest, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "failCloseForTest", nullptr, EffectCloseFaultForTest, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "delayMutationForTest", nullptr, EffectDelayForTest, nullptr, nullptr, nullptr, napi_default, nullptr }
    ,{ "heldForTest", nullptr, EffectHeldForTest, nullptr, nullptr, nullptr, napi_default, nullptr }
#endif
  };
  if (success) success = napi_create_reference(env, args[0], 1, &root->ownerRef) == napi_ok
    && napi_create_object(env, &result) == napi_ok && napi_define_properties(env, result, sizeof(properties) / sizeof(properties[0]), properties) == napi_ok
    && napi_type_tag_object(env, result, &effectRootTag) == napi_ok
    && napi_wrap(env, result, root, FinalizeEffectRoot, nullptr, nullptr) == napi_ok;
  if (!success) {
    EffectRootClose(root); if (root->ownerRef) napi_delete_reference(env, root->ownerRef); delete root;
    napi_throw_error(env, nullptr, "PROTECTED_EFFECT_DENIED"); return nullptr;
  }
  owner->effectRootPinned = true;
  return result;
}

static napi_value StartConfined(napi_env env, napi_callback_info info) { return StartConfinedCore(env, info, false); }
static napi_value StartBrokerConfined(napi_env env, napi_callback_info info) { return StartConfinedCore(env, info, true); }


static napi_value Start(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4]{};
  std::wstring executable, cwd;
  bool array = false; uint32_t count = 0;
  if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 3
      || !String(env, args[0], executable, 8192) || !AbsoluteLocal(executable)
      || napi_is_array(env, args[1], &array) != napi_ok || !array
      || napi_get_array_length(env, args[1], &count) != napi_ok || count > 64
      || !String(env, args[2], cwd, 8192) || !AbsoluteLocal(cwd)) {
    napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  std::wstring command = Quote(executable);
  for (uint32_t i = 0; i < count; ++i) {
    napi_value item{}; std::wstring argument;
    if (napi_get_element(env, args[1], i, &item) != napi_ok || !String(env, item, argument, 8192)) {
      napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
    }
    command += L" " + Quote(argument);
  }
  if (command.size() > 32766) { napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr; }
  napi_value result{};
  napi_property_descriptor properties[] = {
    { "write", nullptr, Write, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "read", nullptr, Read, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "stop", nullptr, Stop, nullptr, nullptr, nullptr, napi_default, nullptr }
  };
  if (napi_create_object(env, &result) != napi_ok
      || napi_define_properties(env, result, sizeof(properties) / sizeof(properties[0]), properties) != napi_ok) {
    napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  if (!ReserveOwner()) { napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr; }
  Owner* owner = new Owner();
#ifdef SA_OWNER_TEST
  wchar_t testDelay[2]{};
  owner->delayWrite = GetEnvironmentVariableW(L"SA_OWNER_TEST_DELAY", testDelay, 2) == 1 && testDelay[0] == L'1';
#endif
  HANDLE childIn = nullptr, childOut = nullptr, childError = nullptr;
  LPPROC_THREAD_ATTRIBUTE_LIST attributes = nullptr;
  bool attributesReady = false;
  PROCESS_INFORMATION process{};
  bool success = false;
  do {
    owner->job = CreateJobObjectW(nullptr, nullptr);
    if (!owner->job) break;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(owner->job, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) break;
    SIZE_T bytes = 0;
    InitializeProcThreadAttributeList(nullptr, 2, 0, &bytes);
    if (!bytes || bytes > 1048576) break;
    attributes = static_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(HeapAlloc(GetProcessHeap(), 0, bytes));
    if (!attributes || !InitializeProcThreadAttributeList(attributes, 2, 0, &bytes)) break;
    attributesReady = true;
    if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, &owner->job, sizeof(owner->job), nullptr, nullptr)) break;
    SECURITY_ATTRIBUTES security{sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
    if (!CreatePipe(&childIn, &owner->input, &security, 0) || !CreatePipe(&owner->output, &childOut, &security, 0)) break;
    childError = CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &security, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (!childError || childError == INVALID_HANDLE_VALUE) break;
    if (!SetHandleInformation(owner->input, HANDLE_FLAG_INHERIT, 0) || !SetHandleInformation(owner->output, HANDLE_FLAG_INHERIT, 0)) break;
    HANDLE inherited[] = { childIn, childOut, childError };
    if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, inherited, sizeof(inherited), nullptr, nullptr)) break;
    STARTUPINFOEXW startup{};
    startup.StartupInfo.cb = sizeof(startup); startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = childIn; startup.StartupInfo.hStdOutput = childOut; startup.StartupInfo.hStdError = childError;
    startup.lpAttributeList = attributes;
    auto environment = Environment();
    std::vector<wchar_t> mutableCommand(command.begin(), command.end());
    mutableCommand.push_back(0);
    if (!CreateProcessW(executable.c_str(), mutableCommand.data(), nullptr, nullptr, TRUE,
          CREATE_SUSPENDED | CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT,
          environment.data(), cwd.c_str(), &startup.StartupInfo, &process)) break;
    Close(childIn); Close(childOut); Close(childError);
    BOOL inJob = FALSE;
    if (!IsProcessInJob(process.hProcess, owner->job, &inJob) || !inJob || ResumeThread(process.hThread) == DWORD(-1)) break;
    owner->process = process.hProcess; process.hProcess = nullptr;
    success = true;
  } while (false);
  Close(childIn); Close(childOut); Close(childError);
  if (!success && process.hProcess) TerminateProcess(process.hProcess, 1);
  Close(process.hThread); Close(process.hProcess);
  if (attributesReady) DeleteProcThreadAttributeList(attributes);
  if (attributes) HeapFree(GetProcessHeap(), 0, attributes);
  if (!success) { delete owner; napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr; }
  if (napi_type_tag_object(env, result, &ownerTypeTag) != napi_ok || napi_wrap(env, result, owner, Finalize, nullptr, nullptr) != napi_ok) {
    delete owner; napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
  }
  return result;
}

#else
static napi_value Start(napi_env env, napi_callback_info) {
  napi_throw_error(env, nullptr, "Process ownership unavailable"); return nullptr;
}
#endif

static napi_value Init(napi_env env, napi_value exports) {
  napi_property_descriptor property = { "start", nullptr, Start, nullptr, nullptr, nullptr, napi_default, nullptr };
  napi_define_properties(env, exports, 1, &property);
#ifdef _WIN32
  napi_value policy{};
  napi_create_string_utf8(env, "LPAC_REGISTRY_READ_CONSOLE_V1", NAPI_AUTO_LENGTH, &policy);
  napi_property_descriptor confined[] = {
    { "policyId", nullptr, nullptr, nullptr, nullptr, policy, napi_default, nullptr },
    { "startConfined", nullptr, StartConfined, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "startBrokerConfined", nullptr, StartBrokerConfined, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "verifyBroker", nullptr, VerifyBroker, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "pinEffectRoot", nullptr, PinEffectRoot, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "pinBaselineFile", nullptr, PinBaselineFile, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "verifyConfined", nullptr, VerifyConfined, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "pinRuntimeFile", nullptr, PinRuntimeFile, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "verifyRuntimeFile", nullptr, VerifyRuntimeFile, nullptr, nullptr, nullptr, napi_default, nullptr }
  };
  napi_define_properties(env, exports, sizeof(confined) / sizeof(confined[0]), confined);
#ifdef SA_OWNER_TEST
  napi_property_descriptor brokerProbe = { "brokerAccessForTest", nullptr, BrokerAccessForTest, nullptr, nullptr, nullptr, napi_default, nullptr };
  napi_define_properties(env, exports, 1, &brokerProbe);
  napi_property_descriptor receipt = { "lastCreatedTestProfile", nullptr, LastCreatedTestProfile, nullptr, nullptr, nullptr, napi_default, nullptr };
  napi_define_properties(env, exports, 1, &receipt);
  napi_property_descriptor capacity = { "ownerCapacityUsed", nullptr, OwnerCapacityUsed, nullptr, nullptr, nullptr, napi_default, nullptr };
  napi_define_properties(env, exports, 1, &capacity);
#endif
#endif
  return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
