#include <windows.h>
#include <winternl.h>
#include <atomic>
#include <string>
#include <thread>
#include <vector>

namespace {
constexpr size_t maxFrame = 1048576;
bool Transfer(HANDLE file, void* bytes, DWORD count, DWORD& actual, bool writing, bool asynchronous) {
  if (!asynchronous) return writing ? WriteFile(file, bytes, count, &actual, nullptr) != FALSE
    : ReadFile(file, bytes, count, &actual, nullptr) != FALSE;
  OVERLAPPED operation{}; operation.hEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  if (!operation.hEvent) return false;
  BOOL success = writing ? WriteFile(file, bytes, count, &actual, &operation)
    : ReadFile(file, bytes, count, &actual, &operation);
  DWORD error = success ? ERROR_SUCCESS : GetLastError();
  if (success || error == ERROR_IO_PENDING) {
    success = GetOverlappedResult(file, &operation, &actual, TRUE);
    error = success ? ERROR_SUCCESS : GetLastError();
  }
  if (!CloseHandle(operation.hEvent)) return false;
  SetLastError(error); return success != FALSE;
}
bool WriteAll(HANDLE target, const std::vector<char>& bytes, bool asynchronous = false) {
  size_t offset = 0;
  while (offset < bytes.size()) {
    DWORD written = 0;
    if (!Transfer(target, const_cast<char*>(bytes.data() + offset), static_cast<DWORD>(bytes.size() - offset), written, true, asynchronous) || !written) return false;
    offset += written;
  }
  return true;
}
struct Frames {
  HANDLE source;
  bool asynchronous = false;
  char buffer[4096]{};
  DWORD offset = 0, count = 0;
  DWORD error = ERROR_INVALID_DATA;
  bool next(std::vector<char>& result) {
    result.clear();
    while (result.size() < maxFrame) {
      if (offset == count) {
        offset = 0;
        if (!Transfer(source, buffer, sizeof(buffer), count, false, asynchronous)) { error = GetLastError(); return false; }
        if (!count) { error = ERROR_HANDLE_EOF; return false; }
      }
      const char byte = buffer[offset++];
      if (!byte) return false;
      result.push_back(byte);
      if (byte == '\n') {
        if (result.size() > 1 && MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, result.data(),
          static_cast<int>(result.size()), nullptr, 0) > 0) return true;
        error = GetLastError(); if (!error) error = ERROR_INVALID_DATA;
        return false;
      }
    }
    error = ERROR_BUFFER_OVERFLOW; return false;
  }
};
bool Endpoint(const std::wstring& name) {
  const std::wstring prefix = L"\\\\.\\pipe\\LOCAL\\SuperAssistant.Broker.";
  return name.size() == prefix.size() + 32 && name.compare(0, prefix.size(), prefix) == 0
    && name.find_first_not_of(L"0123456789abcdef", prefix.size()) == std::wstring::npos;
}
HANDLE OpenEndpoint(const std::wstring& endpoint) {
  // CreateFileW adds FILE_READ_ATTRIBUTES. Keep the endpoint's exact data-only
  // DACL rather than granting unused metadata or pipe-instance creation rights.
  const HMODULE module = GetModuleHandleW(L"ntdll.dll");
  const auto create = module ? reinterpret_cast<decltype(&NtCreateFile)>(GetProcAddress(module, "NtCreateFile")) : nullptr;
  using StatusError = ULONG (WINAPI*)(NTSTATUS);
  const auto statusError = module ? reinterpret_cast<StatusError>(GetProcAddress(module, "RtlNtStatusToDosError")) : nullptr;
  if (!create || !statusError) { SetLastError(ERROR_PROC_NOT_FOUND); return INVALID_HANDLE_VALUE; }
  // Preserve LOCAL resolution in the original AppContainer namespace. No host
  // namespace or caller-selected NT object path is accepted.
  const std::wstring path = L"\\??\\pipe\\" + endpoint.substr(9);
  UNICODE_STRING name{}; name.Buffer = const_cast<PWSTR>(path.c_str());
  name.Length = static_cast<USHORT>(path.size() * sizeof(wchar_t)); name.MaximumLength = name.Length;
  SECURITY_QUALITY_OF_SERVICE qos{sizeof(qos), SecurityIdentification, SECURITY_STATIC_TRACKING, FALSE};
  OBJECT_ATTRIBUTES attributes{}; attributes.Length = sizeof(attributes); attributes.ObjectName = &name;
  attributes.Attributes = 0x40; // OBJ_CASE_INSENSITIVE, deliberately not inheritable.
  attributes.SecurityQualityOfService = &qos;
  IO_STATUS_BLOCK status{}; HANDLE pipe = nullptr;
  const NTSTATUS result = create(&pipe, FILE_READ_DATA | FILE_WRITE_DATA | SYNCHRONIZE, &attributes,
    &status, nullptr, 0, 0, FILE_OPEN, 0, nullptr, 0);
  if (result < 0) { SetLastError(statusError(result)); return INVALID_HANDLE_VALUE; }
  return pipe;
}
}

int wmain(int argc, wchar_t** argv) {
  if (argc != 2 || !Endpoint(argv[1])) return ERROR_INVALID_PARAMETER;
  const HANDLE input = GetStdHandle(STD_INPUT_HANDLE), output = GetStdHandle(STD_OUTPUT_HANDLE);
  if (!input || input == INVALID_HANDLE_VALUE || !output || output == INVALID_HANDLE_VALUE) return ERROR_INVALID_HANDLE;
  Frames requests{input}; std::vector<char> first;
  // Delay connecting until the caller actually supplies its first MCP frame.
  if (!requests.next(first)) return static_cast<int>(0x10000u | (requests.error & 0xffffu));
  HANDLE pipe = OpenEndpoint(argv[1]);
  if (pipe == INVALID_HANDLE_VALUE) return static_cast<int>(0x20000u | (GetLastError() & 0xffffu));
  if (!WriteAll(pipe, first, true)) { CloseHandle(pipe); return 3; }
  HANDLE mainThread = nullptr;
  if (!DuplicateHandle(GetCurrentProcess(), GetCurrentThread(), GetCurrentProcess(), &mainThread, 0, FALSE, DUPLICATE_SAME_ACCESS)) {
    CloseHandle(pipe); return 3;
  }
  std::atomic<bool> failed{false}, stopping{false};
  std::thread replies([&] {
    Frames responses{pipe, true}; std::vector<char> frame;
    while (responses.next(frame)) if (!WriteAll(output, frame)) { failed.store(true); break; }
    if (!stopping.load()) failed.store(true);
    CancelIoEx(pipe, nullptr);
    CancelSynchronousIo(mainThread);
  });
  std::vector<char> frame;
  while (!failed.load() && requests.next(frame)) if (!WriteAll(pipe, frame, true)) { failed.store(true); break; }
  stopping.store(true);
  CancelIoEx(pipe, nullptr);
  CancelSynchronousIo(static_cast<HANDLE>(replies.native_handle()));
  replies.join();
  const bool closed = CloseHandle(pipe) && CloseHandle(mainThread);
  return closed && !failed.load() ? 0 : 3;
}
