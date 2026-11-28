# Enquire

Serve the directory with `python3 -m http.server 8000` and open `http://localhost:8000`, or use the GitHub Pages site.

Summary extracts sentences from your text. Checklist converts your lines into tasks. Chat can also calculate a two-number expression such as 24 × 6 or “eight divided by two.” These tools run in the browser immediately. Conversations stay in local browser storage and can be exported or deleted.

For open-ended chat, choose **Enable local AI**. The first use downloads the pinned SmolLM2-135M-Instruct model (about 184 MB plus the runtime). Transformers.js runs it in a WebAssembly worker on the visitor’s device. The model is small, can make mistakes, and generation speed depends on the device. Internet access is required to fetch missing model files. A stopped worker can be re-enabled using the browser’s cache.

[SmolLM2 model and license](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct)
