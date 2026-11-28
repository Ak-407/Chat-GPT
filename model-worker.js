// The browser loads the runtime and weights only after “Enable local AI”.
const runtime =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';
const model = 'HuggingFaceTB/SmolLM2-135M-Instruct';
const revision = '12fd25f77366fa6b3b4b768ec3050bf629380bac';
let generate, TextStreamer;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const library = await import(runtime);
      library.env.allowLocalModels = false;
      library.env.backends.onnx.wasm.numThreads = 1;
      TextStreamer = library.TextStreamer;
      let previous = -1;
      generate = await library.pipeline('text-generation', model, {
        device: 'wasm',
        dtype: 'q4',
        revision,
        progress_callback: (event) => {
          if (event.status !== 'progress' || !event.file?.endsWith('.onnx') || !event.total) return;
          const percent = Math.floor((event.loaded / event.total) * 100);
          if (percent !== previous) {
            previous = percent;
            self.postMessage({ type: 'progress', percent });
          }
        },
      });
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'generate' && generate) {
      const streamer = new TextStreamer(generate.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => self.postMessage({ type: 'token', text }),
      });
      const answer = await generate(data.messages, {
        max_new_tokens: 160,
        do_sample: false,
        streamer,
      });
      const generated = answer[0]?.generated_text;
      const text = Array.isArray(generated) ? generated[generated.length - 1]?.content : generated;
      if (!text?.trim()) throw new Error('Empty response');
      self.postMessage({ type: 'done', text: text.trim() });
    }
  } catch {
    self.postMessage({ type: 'failed', stage: data.type });
  }
};
