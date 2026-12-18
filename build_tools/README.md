# Подготовка данных для билдов

Для обычного запуска сайта уже есть готовые файлы в `assets/`. Для автономной страницы из корня репозитория выполните `python3 pack.py`. Проверка `node test_model.cjs` использует настоящую сборку движка и фиксированную сборку персонажа. Проверка `python3 test_build.py` требует Playwright для Python и Chrome. Вариант `BROWSER=webkit python3 test_build.py` использует установленный WebKit из Playwright. Обе проверки интерфейса работают на временном локальном порту и с файлом PoE2.html.

## Как пересобрать движок

Ревизия [Path of Building Community для PoE 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/18719539359dcfdc7a8121d88dbc6c2ca60ad816) соответствует дереву 1.0. Перед обновлением проверьте исходный код пакетов. Подготовка запускает Lua из выбранной ревизии. В каталоге, на который указывает `work`, держите неизменённые исходники PoB, Lua 5.2.4 и Emscripten 4.0.21. Скрипты не устанавливают зависимости на сервер.

Команды для macOS выполняются из корня проекта. Потребуются git, Python 3, lxml, Pillow, curl, make и компилятор C.

```bash
work="$(mktemp -d)"
git clone --filter=blob:none --no-checkout https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.git "$work/pob"
git -C "$work/pob" sparse-checkout set src runtime/lua
git -C "$work/pob" checkout 18719539359dcfdc7a8121d88dbc6c2ca60ad816
git clone https://github.com/emscripten-core/emsdk.git "$work/emsdk"
git -C "$work/emsdk" checkout 7f4280111b8477703938110161e480c85229f710
"$work/emsdk/emsdk" install 4.0.21
"$work/emsdk/emsdk" activate 4.0.21
source "$work/emsdk/emsdk_env.sh"
curl -fsSL https://www.lua.org/ftp/lua-5.2.4.tar.gz -o "$work/lua.tar.gz"
echo "b9e2e4aad6789b3b63a056d442f7b39f0ecfca3ae0f1fc0ae4e9614401b69f4b  $work/lua.tar.gz" | shasum -a 256 -c -
tar -xzf "$work/lua.tar.gz" -C "$work"
make -C "$work/lua-5.2.4" generic
bash build_tools/compile_lua.sh "$work/lua-5.2.4" "$work/wasm.js"
python3 build_tools/prepare_engine.py "$work"
```

`prepare_engine.py` переносит несколько конструкций LuaJIT в Lua 5.2, открывает вычисленные коэффициенты обычного удара для просмотра и создаёт изолированный пакет с данными и кодом. Логика передачи параметров в PoB находится в `planner.lua`. `worker.js` распаковывает пакет в файловую систему WebAssembly. Код импортированного билда передаётся в движок как JSON с проверенными полями, предметы собираются из локального каталога. Расчётный модуль не обращается к GGG.

## Как обновить каталог

После подготовки движка используйте тот же каталог. Загрузчик кеширует страницы PoE2DB на двух языках и иконки в `$work/db` и `$work/art`. Свежая выгрузка может отличаться от включённой в репозиторий. Используйте новую рабочую папку при обновлении версии. Сверяйте изменения и перечень несовпадений перед публикацией.

```bash
python3 build_tools/fetch_db.py "$work"
python3 build_tools/prepare_catalog.py "$work"
python3 pack.py
node test_model.cjs
python3 test_build.py
```

Каталог связывает идентификаторы баз и умений из PoB с названиями, изображениями, диапазонами, тегами и группами модификаторов из [PoE2DB](https://poe2db.tw/ru/Modifiers). Графика и игровые данные принадлежат Grinding Gear Games. Условия сторонних компонентов поставляются в `assets/pob.LICENSE.txt`. При смене версии проверьте идентификаторы особых пассивных узлов в `build-model.js`, совпадение рядов атласов с CSS, совместимость сохранённых идентификаторов и эталонное значение контрольного расчёта.
