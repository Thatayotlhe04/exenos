# ORBIT chat smoke test

After building the app as described in [README.md](README.md), open `ORBIT.html` in a browser or launch `ORBIT.app` on a supported Mac.

1. Ask “Compare both splits”. Check for 144 of 150 passes on 24 frames and 41 of 100 on 40 frames. Expand Sources to inspect the evidence.
2. Ask “Show case 1 on 40 frames”, then “Next failure”. Check that the split stays on 40 frames.
3. If the Apple model is available, ask “What is a triangle?” and check that the reply is labeled as generated on this device. Archive queries should still use the recorded results.
4. Start a new chat and reopen the first one in the sidebar. Export any conversations you want to keep. Local chat history does not sync across browsers or devices.
