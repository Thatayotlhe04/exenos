# ORBIT Chat

ORBIT Chat is a read-only companion to the EXENOS DeepScience synthetic geometry checkpoint. The geometry network does not generate language. This interface answers questions from its archived outputs. It does not train, execute new geometric inference, run jobs or modify weights.

## Start

Open ORBIT.html in a browser. No web server, account, API key or internet connection is required. The browser edition uses the browser's optional on-device LanguageModel API only when it reports an existing model available. The Apple silicon edition uses the macOS 26 Foundation Models framework. When generation is unavailable, recorded results and the supported archive questions still work. A ready indicator describes availability, which can change if a model call fails.

Try a sequence of questions in one conversation.

1. Compare both splits.
2. Why did the long chains fail?
3. Show case 1 on 40 frames.
4. Next failure.
5. Show the sources.

Use **Explore questions** for additional topics. Cases use zero-based IDs. The local parser recognises selected English questions and follow-ups. It can misinterpret questions. Open-ended responses from the optional language model are labelled separately and may contain errors. The quoted scores are synthetic feasibility rates.

## Data and controls

All 250 benchmark rows, 960 binary proposal results and summary records are embedded during the build. Files are read relative to this directory's parent. Rebuilding runs the checkpoint audit. Source disclosures list SHA-256 digests of the original files. No account credentials or customer records are required.

Chats are stored in local web storage when available. Each copy retains up to 30 chats with 80 turns each. They are readable by anyone with access to that local profile. Keep confidential material out of the chat. Use Export conversation to save a plain-text copy and About ORBIT to clear history. The on-device generator receives up to four recent turns plus the current prompt and a short checkpoint summary. There is no remote inference endpoint or tool execution.

## Rebuild

From deepscience/chat, run the following with Python 3.12, NumPy and Node 24.

```sh
python3 build.py
node checks.cjs
```

On Apple silicon with the macOS 26 SDK, run `sh build-mac.sh` to create the locally signed app. It is not notarized. The browser edition is available separately.

The checks exercise the embedded archive, simulated controls, conversation history and an on-device test double. They do not certify a working system language model on any particular device.
