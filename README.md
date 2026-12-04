# FeinChat

FeinChat is a portable Windows app for text conversations with language models. Bring your own API key, choose a model, and chat in a single window. Your conversation history stays in the app folder and remains available if you switch providers.

**0.2.0** · **Windows 11 x64** · **[MIT License](LICENSE)**

## Get started

1. Download `FeinChat-Windows-x64_0.2.0.7z` from the GitHub **Releases** page and extract the entire archive to a writable folder.
2. Run `FeinChat.exe` from that folder. The .7z includes the runtime and needs no installer.
3. Click **New chat**. On first use, choose a provider, enter your API key, and click **Save connection**. You can enter a default text model ID when you save the connection.
4. If you left the model ID blank, open **Chat settings**. Type an ID or use **Browse models → Refresh models** to load the provider’s list and choose a model. Click **Apply to chat**.
5. Press **Enter** to send a message or **Shift+Enter** for a new line. Replies stream as they arrive. **Stop** cancels the request and keeps the text already received.

## A look inside

### The main window

The first launch opens to an empty chat workspace. The sidebar holds **New chat**, your chat list, the light and dark theme toggle, and the **Settings** gear.

![Empty FeinChat workspace with New chat, the theme toggle, and Settings in the sidebar](docs/screenshots/1.png)

### Conversations

Your messages appear on the right, and replies appear on the left under the assistant’s display name. Markdown renders headings, bold text, lists, dividers, and code blocks with a copy button, as shown in the Python example below.

Use the **⋯** menu beside a chat to rename, pin, unpin, or delete it. You can copy, edit, or delete messages and regenerate assistant replies. FeinChat asks for confirmation before removing later messages affected by an edit, deletion, or regeneration.

**Branch into new chat** copies the conversation through the selected message and carries over the chat settings. The new chat has its own history and starts tracking usage from its first request.

![A user message and a reply labeled Gemini, with Markdown headings, bold text, a divider, and a Python code block](docs/screenshots/2.png)

### Provider catalog

Open **Settings → Add connection** to choose from the 12 built-in provider profiles. Each profile fills in the HTTPS base URL.

- OpenRouter
- Venice.ai
- abliteration.ai
- UncensoredLLM.ai
- OpenUncensored
- Refuseless
- RouterHub
- Morph
- DeepSeek
- Groq
- Together AI
- OpenAI

Choose **Custom provider** to enter your own HTTPS base URL for an OpenAI-compatible Chat Completions API.

![Provider catalog showing all 12 profiles and the Custom provider option](docs/screenshots/3.png)

### Connection settings

The connection editor shows the host that receives your API key and messages. Set the default model ID, temperature, and output token limit here. **Browse models** is available after you save the connection with an API key. Search by name or ID and use **Refresh models** to update the locally saved list. You can always type a model ID directly. Morph uses manual model IDs.

![OpenRouter connection editor showing the HTTPS base URL, a masked saved key, and default model settings](docs/screenshots/4.png)

### Chat settings and usage

Click the model ID in the chat header or choose **Chat settings** from the chat’s **⋯** menu. You can switch the connection or model while keeping the chat’s history and usage. FeinChat asks for confirmation before future requests can send the chat history to a different API host.

- **Preset:** choose a saved configuration or use **Save as preset** to reuse the current settings. Choosing a preset fills the form for review.
- **Chat model ID:** type an ID or pick a model with **Browse models**.
- **Assistant display name** and **System instructions:** name the assistant in the interface and optionally guide future replies with instructions sent to the model.
- **Temperature** and **Max output tokens:** set values for this chat. Blank fields inherit the connection settings or the API defaults.
- **Usage:** see input, output, and total tokens and the cost reported by the provider. This example shows USD. Totals can be partial when some requests lack usage data.

Click **Apply to chat** to save settings.

![Chat settings showing presets, the model picker, assistant name, system instructions, generation parameters, token totals, and cost in USD](docs/screenshots/5.png)

## Data and portability

FeinChat keeps its working files in `data/` beside `FeinChat.exe`. The SQLite database at `data/feinchat.sqlite3` stores your conversations, connections, API keys, settings, usage, presets, and model catalogs. API keys are stored without encryption. Keep `data/` private when sharing the app.

To move FeinChat, close it and copy the entire app folder. To update from 0.1.0, close your existing copy, extract 0.2.0 into a separate folder, and copy your existing `data/` beside the new EXE. Version 0.2.0 updates the copied database when it opens. Keep the original folder until you verify the update.

Generating a reply sends the current conversation, model ID, optional system instructions, and applicable generation settings to your configured API over HTTPS. The API key goes in the authorization header. Refreshing a model catalog sends an authenticated list request without chat history or instructions. Your provider’s retention policy still applies to its requests.

## Build from source

FeinChat uses Electron, React, Vite, and SQLite. On Windows x64, use Node.js 22.13 or newer from the 22.x series, or Node.js 24. Run these commands from the project root in PowerShell.

```powershell
npm.cmd run setup      # Install project dependencies
npm.cmd run dev        # Build the UI and launch FeinChat
npm.cmd run check      # Run tests with simulated API responses
npm.cmd run portable   # Build the unpacked Windows x64 release
```

The portable build goes to `release/build-.../win-unpacked/`. To distribute it, ZIP the entire `win-unpacked` folder.
