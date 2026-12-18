# Выпуск Arch Linux

## Локальная сборка

Сборку выполняйте в Linux:

```bash
npm ci
npm run dist
```

Нужен `fpm` (Ruby gem). Артефакт `.pacman` появится в `release/`. Установка пакета:

```bash
sudo pacman -U release/Copilot-<version>-x64.pacman
```

## GitHub Release

Workflow `.github/workflows/release-arch.yml` запускается по тегу `v*` или вручную. Он проверяет типы и тесты, собирает `.pacman`, компилирует whisper.cpp с CUDA и прикладывает оба файла к GitHub Release.

CPU sidecar скачивается из официального релиза whisper.cpp. CUDA sidecar публикуется как `whisper-linux-cuda-x64.tar.gz`; перед распаковкой приложение сверяет digest из метаданных GitHub Release.
