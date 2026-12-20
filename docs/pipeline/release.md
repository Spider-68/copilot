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

Чтобы опубликовать CUDA-движок для уже собранной версии или восстановить отсутствующий релиз, запустите workflow вручную в GitHub Actions и укажите `release_tag`, например `v0.2.0`. Workflow создаст или обновит релиз только если тег совпадает с `version` в `package.json`; ручной запуск без `release_tag` только соберёт и сохранит артефакты выполнения. Для обновления только приложения без долгой CUDA-компиляции задайте `build_cuda: false`: workflow повторно использует CUDA-архив указанного существующего релиза.

CPU sidecar скачивается из официального релиза whisper.cpp. CUDA sidecar публикуется как `whisper-linux-cuda-x64.tar.gz`; перед распаковкой приложение сверяет digest из метаданных GitHub Release.

CUDA-шаг релизного workflow проверяет разрешение runtime-зависимостей и наличие параметра выбора GPU в собранном `whisper-server`. Для проверки реального выполнения CUDA-ядер на Linux-машине с NVIDIA GPU, установленным драйвером и готовыми sidecar/model запустите:

```bash
COPILOT_CUDA_SERVER=/path/to/whisper-server \
COPILOT_CUDA_MODEL=/path/to/ggml-large-v3-turbo-q5_0.bin \
npm run test:cuda
```

Этот smoke-тест запускает локальный whisper-server, выполняет inference и проверяет CUDA-инициализацию в его логах. Он требует `nvidia-smi`; на обычных CI runners без GPU запускается только сборочная/пакетная проверка.
