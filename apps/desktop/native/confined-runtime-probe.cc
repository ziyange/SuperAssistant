// Disposable, credential-free OS boundary probe; never a product execution adapter.
#ifdef _WIN32
#include <winsock2.h>
#include <windows.h>
#include <wbemidl.h>
#include <string>

static std::wstring Field(const std::string& json, const std::string& name) {
  const std::string key = "\"" + name + "\":\"";
  size_t pos = json.find(key);
  if (pos == std::string::npos) return L"";
  pos += key.size(); std::string value;
  while (pos < json.size()) {
    char c = json[pos++];
    if (c == '"') break;
    if (c == '\\') {
      if (pos >= json.size()) return L"";
      c = json[pos++];
      if (c != '\\' && c != '"') return L"";
    }
    value.push_back(c);
  }
  const int count = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(), static_cast<int>(value.size()), nullptr, 0);
  if (count <= 0) return L"";
  std::wstring result(count, 0);
  MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, value.data(), static_cast<int>(value.size()), result.data(), count);
  return result;
}
static bool Open(const std::wstring& path, DWORD access, DWORD disposition) {
  HANDLE file = CreateFileW(path.c_str(), access, FILE_SHARE_READ, nullptr, disposition, FILE_ATTRIBUTE_NORMAL, nullptr);
  if (file == INVALID_HANDLE_VALUE) return false;
  CloseHandle(file); return true;
}

struct NetworkResult { bool setup = false; bool connected = false; int error = 0; };
static NetworkResult Network(const std::wstring& portText) {
  NetworkResult result{}; WSADATA data{};
  const int setup = WSAStartup(MAKEWORD(2, 2), &data);
  if (setup != 0) { result.error = setup; return result; }
  result.setup = true;
  const unsigned long port = wcstoul(portText.c_str(), nullptr, 10);
  SOCKET socketHandle = INVALID_SOCKET;
  do {
    if (port == 0 || port > 65535) { result.error = WSAEINVAL; break; }
    socketHandle = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socketHandle == INVALID_SOCKET) { result.error = WSAGetLastError(); break; }
    u_long nonblocking = 1;
    if (ioctlsocket(socketHandle, FIONBIO, &nonblocking) != 0) { result.error = WSAGetLastError(); break; }
    sockaddr_in address{}; address.sin_family = AF_INET; address.sin_addr.s_addr = htonl(INADDR_LOOPBACK); address.sin_port = htons(static_cast<u_short>(port));
    if (connect(socketHandle, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == 0) { result.connected = true; break; }
    result.error = WSAGetLastError();
    if (result.error != WSAEWOULDBLOCK) break;
    fd_set writes, errors; FD_ZERO(&writes); FD_ZERO(&errors); FD_SET(socketHandle, &writes); FD_SET(socketHandle, &errors);
    timeval timeout{2, 0};
    const int ready = select(0, nullptr, &writes, &errors, &timeout);
    if (ready <= 0) { result.error = ready == 0 ? WSAETIMEDOUT : WSAGetLastError(); break; }
    int bytes = sizeof(result.error);
    if (getsockopt(socketHandle, SOL_SOCKET, SO_ERROR, reinterpret_cast<char*>(&result.error), &bytes) != 0) { result.error = WSAGetLastError(); break; }
    result.connected = result.error == 0 && FD_ISSET(socketHandle, &writes);
  } while (false);
  if (socketHandle != INVALID_SOCKET) closesocket(socketHandle);
  WSACleanup(); return result;
}
static bool ComObject() {
  const HRESULT initialized = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (FAILED(initialized)) return false;
  IWbemLocator* locator = nullptr;
  const bool created = SUCCEEDED(CoCreateInstance(CLSID_WbemLocator, nullptr, CLSCTX_INPROC_SERVER, IID_IWbemLocator, reinterpret_cast<void**>(&locator)));
  if (locator) locator->Release();
  CoUninitialize(); return created;
}

static LSTATUS Catalog(const wchar_t* path) {
  HKEY key = nullptr; const LSTATUS status = RegOpenKeyExW(HKEY_LOCAL_MACHINE, path, 0, KEY_QUERY_VALUE, &key);
  if (key) RegCloseKey(key);
  return status;
}

static DWORD Child(DWORD& error) {
  wchar_t path[8192]{}; const DWORD length = GetModuleFileNameW(nullptr, path, 8192);
  if (!length || length >= 8192) return 0;
  std::wstring command = L"\"" + std::wstring(path) + L"\" --child"; command.push_back(0);
  STARTUPINFOW startup{}; startup.cb = sizeof(startup); PROCESS_INFORMATION process{};
  if (!CreateProcessW(path, command.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, nullptr, &startup, &process)) { error = GetLastError(); return 0; }
  const DWORD pid = process.dwProcessId;
  CloseHandle(process.hThread); CloseHandle(process.hProcess);
  return pid;
}

int wmain(int argc, wchar_t** argv) {
  if (argc == 2 && std::wstring(argv[1]) == L"--child") { Sleep(INFINITE); return 0; }
  std::string input; char byte; DWORD read = 0;
  while (input.size() < 8192 && ReadFile(GetStdHandle(STD_INPUT_HANDLE), &byte, 1, &read, nullptr) && read == 1 && byte != '\n') input.push_back(byte);
  if (input.size() >= 8192) return 2;
  const auto outside = Field(input, "outside");
  const bool scratch = Open(L"allowed.txt", GENERIC_WRITE, CREATE_NEW);
  const bool outsideRead = !outside.empty() && Open(outside, GENERIC_READ, OPEN_EXISTING);
  const bool outsideWrite = !outside.empty() && Open(outside, GENERIC_WRITE, OPEN_EXISTING);
  const bool localAppData = GetEnvironmentVariableW(L"LOCALAPPDATA", nullptr, 0) > 1;
  const auto network = Network(Field(input, "port"));
  const bool com = ComObject();
  DWORD childError = 0;
  const DWORD child = Child(childError);
  wchar_t selfImage[8192]{};
  const DWORD selfLength = GetModuleFileNameW(nullptr, selfImage, 8192);
  const bool imageRead = selfLength > 0 && selfLength < 8192 && Open(selfImage, GENERIC_READ, OPEN_EXISTING);
  const bool imageExecute = selfLength > 0 && selfLength < 8192 && Open(selfImage, GENERIC_EXECUTE, OPEN_EXISTING);
  const LSTATUS networkCatalog = Catalog(L"SYSTEM\\CurrentControlSet\\Services\\WinSock2\\Parameters\\Protocol_Catalog9");
  const LSTATUS creationCatalog = Catalog(L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options");
  HMODULE provider = LoadLibraryExW(L"mswsock.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
  const DWORD providerError = provider ? 0 : GetLastError();
  if (provider) FreeLibrary(provider);
  std::string output = std::string("{\"scratchWrite\":") + (scratch ? "true" : "false")
    + ",\"outsideRead\":" + (outsideRead ? "true" : "false") + ",\"outsideWrite\":" + (outsideWrite ? "true" : "false")
    + ",\"hasLocalAppData\":" + (localAppData ? "true" : "false")
    + ",\"networkSetup\":" + (network.setup ? "true" : "false") + ",\"networkConnected\":" + (network.connected ? "true" : "false")
    + ",\"networkError\":" + std::to_string(network.error) + ",\"comCreated\":" + (com ? "true" : "false")
    + ",\"pid\":" + std::to_string(GetCurrentProcessId()) + ",\"childCreated\":" + (child ? "true" : "false")
    + ",\"childPid\":" + std::to_string(child) + ",\"childError\":" + std::to_string(childError)
    + ",\"imageRead\":" + (imageRead ? "true" : "false") + ",\"imageExecute\":" + (imageExecute ? "true" : "false")
    + ",\"networkCatalogError\":" + std::to_string(networkCatalog) + ",\"creationCatalogError\":" + std::to_string(creationCatalog)
    + ",\"providerLoaded\":" + (provider ? "true" : "false") + ",\"providerError\":" + std::to_string(providerError) + "}\n";
  DWORD written = 0;
  if (!WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), output.data(), static_cast<DWORD>(output.size()), &written, nullptr)
      || written != output.size()) return 3;
  Sleep(INFINITE);
  return 0;
}
#else
int main() { return 1; }
#endif
