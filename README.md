# Resume Chatbot

A chatbot that answers questions about a resume and highlights the part each answer came from. It runs entirely in the visitor's browser: no server, no API key and no running cost.

![Chat on the left, resume on the right with the matching section highlighted](screenshot.jpg)

## Features

- **Understands reworded questions.** "How do I reach you" finds the contact details even though the words differ.
- **Doesn't invent facts.** Every answer is assembled from `resume.json`. If nothing matches well enough, the bot says so.
- **Shows its source.** The matching resume section is highlighted.
- **Private.** Questions are processed on the visitor's device.
- **Still works if the AI model can't load,** by falling back to keyword matching.

## How it works

1. `engine.js` turns `resume.json` into a list of possible answers, each with example questions.
2. [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2), a small open-source model, converts the example questions into vectors using [Transformers.js](https://github.com/huggingface/transformers.js).
3. The visitor's question is converted the same way and compared by cosine similarity.
4. The closest answer is shown if it scores above a threshold. Skills, projects and companies asked for by name are matched directly.

This is semantic search, not a text-generating model like ChatGPT. That is why it is free to run and can't make up facts, and also why it doesn't write free-form replies or remember earlier questions.

## Run it locally

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000>. The tests are at <http://localhost:8000/tests.html>. The first visit downloads the model (about 23 MB), which the browser then caches.

## Use your own resume

Edit `resume.json` and set `"isSample"` to `false`. Add your own questions and answers under `faq`. A project can also have a `questions` list of extra ways people might ask about it. The file is public once published, so leave out your phone number and home address.

## Files

| File | Purpose |
|---|---|
| `resume.json` | The resume content |
| `engine.js` | Matches questions to answers |
| `model.js` | Loads the AI model |
| `app.js`, `index.html`, `style.css` | The page |
| `tests.html`, `tests.js` | Tests, run in the browser |
