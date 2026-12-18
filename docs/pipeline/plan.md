# План разработки

1. Desktop-оболочка: dashboard, overlay, tray и горячие клавиши.
2. Локальное хранилище: SQLite, настройки и системное хранилище секретов.
3. Провайдеры: потоковые ответы, отмена, лимиты расходов и офлайн-режим.
4. Разговор: VAD, whisper.cpp, транскрипты и детектор вопросов.
5. Контекст: импорт документов, локальный поиск и ответы на основе источников.
6. Arch Linux: `.pacman` сборка, релизный workflow и Linux CPU/CUDA sidecar.

## Проверки перед выпуском

```bash
npm ci
npm run typecheck
npm test
npm run dist
```

Пакет устанавливается командой `sudo pacman -U release/Copilot-<version>-x64.pacman`.
