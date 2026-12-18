# Copilot

Локальное desktop-приложение на Electron и React для распознавания речи и подсказок в оверлее. Проект собирается для Arch Linux в пакет `.pacman`.

## Возможности

- Захват микрофона и доступного системного звука.
- Локальное распознавание whisper.cpp: CPU по умолчанию, отдельный CUDA-движок для NVIDIA.
- Ответы на основе профиля и импортированных документов.
- Подключение OpenAI, Anthropic, Gemini, Ollama и OpenAI-совместимых API.
- История в SQLite, настройки приватности, офлайн-режим и лимиты расходов.

## Стек

- Electron 45, React 19, TypeScript, Vite.
- SQLite через `node:sqlite`; секреты — через системное хранилище Electron `safeStorage`.
- Распознавание — whisper.cpp sidecar; CPU архивы проверяются по SHA-256.
- Linux NVIDIA CUDA архив собирается вместе с релизом приложения и проверяется по digest релиза.

## Разработка и сборка

```bash
npm ci
npm run typecheck
npm test
npm run dev
npm run dist
```

Для `npm run dist` нужна Linux-система и `fpm` (Ruby gem); результат — `release/Copilot-<version>-x64.pacman`. Workflow релиза устанавливает `fpm` автоматически.

Данные приложения находятся в `~/.config/copilot` или в каталоге `XDG_CONFIG_HOME`.
