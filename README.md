# 🎄 Christmas Tree · 一封圣诞来信

> 今夜的雪和星光，都是为你落下来的。

一张可以用手势拆开的 3D 圣诞贺卡。张开手掌，松枝从树梢开始化作金色星尘，铺成一整片冰蓝与淡紫的银河。握紧拳头，星光从四面八方飞回枝头，最后点亮树顶的星星。

**[打开圣诞贺卡 ↗](https://dengfang11.github.io/Christmas-Tree/)**

## 收到这封信，先试试这三件事

1. **轻触火漆信封**。开场星光散开，背景音乐随之淡入并循环播放。左下角的声音按钮可以暂停或继续播放。
2. **点亮 24 盏彩灯**。轻点圣诞树，一盏盏点亮灯串。全部点亮后，试着点一下夜空，在指尖放一朵烟花。树下的三份礼物里还各藏着一句祝福。
3. **拆信，留下一颗星**。点击「拆开这封信」阅读祝福，再往下滚动，写下一句愿望。点一下新挂上的星星，就能重读它。愿望只保留在当前页面，刷新后会消失。

## 互动指南

电脑和手机都可以直接操作。想隔空控制圣诞树，在首屏点击「摄像头手势」，允许访问摄像头，再把手放进预览框。

| 想做什么 | 鼠标、触屏或键盘 | 摄像头手势 |
| --- | --- | --- |
| 让松枝化成漫天星尘 | 点击「散开星尘」或按空格 | 张开手掌 |
| 让星尘重新聚成树 | 点击「聚合星尘」或按空格 | 握拳 |
| 转动视角 | 左右拖动，或按住 ← / → | 星云展开后左右移动手掌 |
| 牵动星光 | 在星云中移动鼠标或划动手指 | 在星云中移动指尖 |
| 拆开指定礼物 | 点击礼盒 | 将光标移到礼盒上，捏合拇指和食指 |

摄像头默认关闭。手势识别使用随项目提供的 MediaPipe 模型，在浏览器本地完成，画面不会上传。滚动离开首屏或切换到其他标签页时，页面会关闭摄像头。

## 本地运行

项目使用原生 HTML、CSS 和 JavaScript，Three.js 和手势识别模型都放在仓库里。无需安装 npm 依赖或执行构建。

安装 Git 和 Python 3 后，在终端运行以下命令。

```bash
git clone https://github.com/dengfang11/Christmas-Tree.git
cd Christmas-Tree
python3 -m http.server 8000 --bind 127.0.0.1
```

打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。如果已经下载了项目，直接在包含 `index.html` 的目录运行最后一条命令即可。

- **想在手机上试手势**，请打开上方的 HTTPS 在线体验链接。本地调试建议使用 `localhost` 或 `127.0.0.1`，直接双击 HTML 文件可能导致模型无法加载。
- **看不到圣诞树**，请检查浏览器是否支持 WebGL 2。即使 3D 场景无法显示，也可以向下滚动阅读信件。
- **希望减少动画**，可以启用系统的「减少动态效果」。页面会跳过开场过渡，并直接切换圣诞树和星云。

## 写一封自己的圣诞来信

先在 [index.html](index.html) 搜索「改这里」，换掉称呼、正文、署名和日期。信末和页面底部各有一处落款，记得一起修改。

| 想修改的内容 | 从这里开始 |
| --- | --- |
| 三份礼物里的祝福 | [js/config.js](js/config.js) 中每个 `gifts` 条目的 `text` |
| 散开与聚合的时长 | [js/config.js](js/config.js) 中的 `tree.scatterSeconds` 和 `tree.gatherSeconds`，默认分别为 3.2 秒和 2.8 秒 |
| 星云配色与扩散范围 | [js/config.js](js/config.js) 中的 `nebula.ice`、`lilac`、`core` 和 `spread` |
| 手机和电脑的星点数量 | [js/config.js](js/config.js) 中的 `tree.starsTouch` 和 `tree.stars` |
| 开场信封与星尘动画 | [css/intro.css](css/intro.css) 控制信封外观，[js/intro.js](js/intro.js) 绘制环绕星尘 |
| 背景音乐 | 修改 [index.html](index.html) 中 `<audio id="bgm">` 的 `src`，在 [js/music.js](js/music.js) 调整音量和淡入淡出时长 |

发布前请确认信件内容适合公开，并使用有权分享的音乐。信件和礼物文案都直接写在前端文件中，知道页面地址的人可以查看。

## 代码导览

页面按 [index.html](index.html) 中的脚本顺序加载。3D 场景的各模块通过 `window.Xmas` 协作。

- **雪夜与运镜** · [stage.js](js/stage.js) 管理渲染、相机和动画进度，[sky.js](js/sky.js) 绘制月亮、极光、飘雪和星云。
- **松枝与星尘** · [foliage.js](js/foliage.js) 生成松针并记录针尖坐标，[tree.js](js/tree.js) 让星点从这些位置出发。两者共用 `scatterMix`，所以动画中途握拳，星尘也能平滑回到枝头。
- **互动与祝福** · [gestures.js](js/gestures.js) 处理手势、拖动和键盘，[pointer.js](js/pointer.js) 处理点击与星光轨迹，[ui.js](js/ui.js) 负责翻信、进度提示和许愿表单。

项目使用 Three.js 0.188.0 和 MediaPipe Tasks Vision 0.10.3。依赖文件随项目存放在 [vendor/](vendor/)，手势模型的来源及许可见 [NOTICE.txt](vendor/mediapipe/NOTICE.txt)。
