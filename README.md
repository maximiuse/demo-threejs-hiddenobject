# Cyber2you: разборная модель киборга на Three.js

```bash
npm install
npm run dev           # лендинг: http://localhost:5173, просмотр модели: /viewer.html
npm run build         # лендинг одним файлом: dist/index.html, открывается без сервера
npm run build:viewer  # просмотр модели: dist-viewer/ (нужен сервер)
```

## Лендинг клиники

| Путь | Что внутри |
| --- | --- |
| `index.html`, `src/landing/style.css` | тексты, разметка, оформление |
| `src/landing/data.js` | описания и цены имплантов, комплекты конструктора, цвета неона |
| `src/landing/main.js` | сцены по скроллу (`choreograph`), камера, сканер, подсказки, кулак, форма |
| `src/landing/look.js` | шейдеры тела: сканер, луч, голограмма, растворение, подсветка |
| `src/landing/world.js` | город, дождь, частицы, свет, финальная обработка кадра |
| `src/landing/model/*.glb` | облегчённая модель, результат `npm run web` |

После `npm run bake` выполните `npm run web`, чтобы обновить модель на лендинге.

## Как устроено

Модель целиком описана кодом: каждая деталь задана функцией расстояния (SDF), пластины «укладываются»
на поверхность тела по контурам, снятым с референсов (`docs/references`, в репозиторий не входят). Скрипт запекает детали в GLB,
приложение загружает готовые файлы и назначает материалы.

| Путь | Что внутри |
| --- | --- |
| `model/sdf.js`, `model/mesher.js`, `model/kit.js` | примитивы, построение сетки, узлы сцены, винты, кабели |
| `model/bodies.js`, `model/garment.js`, `model/hand.js` | базовые формы: голова, торс, куртка, кисть |
| `model/parts/*.js` | сборки: `head`, `torso`, `jacket`, `chest`, `armL` (кибер), `armR` (живая) |
| `public/model/*.glb` | результат `npm run bake` |
| `src/cyborg.js` | класс `Cyborg`: загрузка, разборка, слои, изоляция |
| `src/materials.js`, `src/stage.js`, `src/aoPass.js` | материалы, свет, постобработка |
| `viewer.html`, `src/ui.js`, `src/main.js` | интерфейс просмотра |

После правки деталей: `npm run bake -- armL` (одна сборка) или `npm run bake` (все).
`RES=1.6 npm run bake -- head` даёт быстрый черновик.

## Иерархия и разборка

`group` (узел) → `component` (имплант) → `part` (деталь, винт). Узлы `rig` — суставы кибер-руки
(`armL_upper`, `armL_fore`, `armL_hand`), их можно вращать для анимации.

У каждого узла в `userData` лежат `id`, `kind`, `ru`, `en`, `layer` и `explode` — смещение
в координатах родителя при полной разборке. Эти данные записаны и в GLB (`extras`).

```js
import { Cyborg } from './src/cyborg.js';

const cyborg = await Cyborg.load();
scene.add(cyborg);

cyborg.setExplode(0.6);                     // вся модель, 0..1
cyborg.setExplode(1, 'armL_forearm');       // только предплечье
cyborg.setExplode(null, 'armL_forearm');    // снова следовать общей разборке
cyborg.isolate('chest');                    // показать один узел (или массив id), null — всё
cyborg.setLayer('skin', 'ghost');           // skin | cloth: solid | ghost | hidden
cyborg.setVisible('head_scalp', false);
cyborg.highlight('head_temple_L');
cyborg.components('head');                  // импланты узла
cyborg.get('chest_reactor');                // обычный THREE.Group

cyborg.update(dt);                          // каждый кадр
```

В консоли страницы `viewer.html` объект доступен как `cyborg`.
