# Текущее состояние

Проект настроен на выпуск пакета Arch Linux `.pacman`.

- `npm run dist` собирает Linux-приложение через `electron-builder --linux pacman`.
- `npm run dist:dir` собирает распакованную Linux-версию.
- CPU ASR использует официальные Linux x64/arm64 архивы whisper.cpp.
- CUDA sidecar Linux x64 компилируется workflow релиза.
- Функции экранирования окон из захвата не входят в приложение.

Проверки выполняются `npm run typecheck`, `npm test` и сборкой `npm run dist` в Linux runner. Полный нативный `.pacman` не собирается на других ОС.
