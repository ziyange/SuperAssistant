{
  "targets": [
    {
      "target_name": "wincred_native",
      "sources": [ "wincred-addon.cc" ],
      "conditions": [
        [ "OS=='win'", { "libraries": [ "Advapi32.lib", "Bcrypt.lib" ] } ]
      ]
    },
    {
      "target_name": "process_owner",
      "sources": [ "process-owner-addon.cc" ],
      "conditions": [ [ "OS=='win'", { "libraries": [ "Userenv.lib", "Advapi32.lib", "Bcrypt.lib", "Wintrust.lib", "Crypt32.lib" ] } ] ]
    },
    {
      "target_name": "process_owner_test",
      "sources": [ "process-owner-addon.cc" ],
      "defines": [ "SA_OWNER_TEST" ],
      "conditions": [ [ "OS=='win'", { "libraries": [ "Userenv.lib", "Advapi32.lib", "Bcrypt.lib", "Wintrust.lib", "Crypt32.lib" ] } ] ]
    },
    {
      "target_name": "confined_runtime_probe",
      "type": "executable",
      "sources": [ "confined-runtime-probe.cc" ],
      "conditions": [ [ "OS=='win'", { "libraries": [ "Ws2_32.lib", "Ole32.lib", "Wbemuuid.lib", "Advapi32.lib" ],
        "msvs_settings": { "VCCLCompilerTool": { "RuntimeLibrary": 0 } }
      } ] ]
    },
    {
      "target_name": "wincred_test",
      "sources": [ "wincred-addon.cc" ],
      "defines": [ "SA_WINCRED_TEST" ],
      "conditions": [
        [ "OS=='win'", { "libraries": [ "Advapi32.lib", "Bcrypt.lib" ] } ]
      ]
    },
    {
      "target_name": "protected_mcp_bridge",
      "type": "executable",
      "sources": [ "protected-mcp-bridge.cc" ],
      "conditions": [ [ "OS=='win'", {
        "msvs_settings": { "VCCLCompilerTool": { "RuntimeLibrary": 0 } }
      } ] ]
    }
  ]
}
