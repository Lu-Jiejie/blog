import type { SteamManual } from '~/types'

/** Steam 的人写部分：中文名覆盖、api.json 里没有的补录、要隐藏的条目 */
export const steamManual: SteamManual = {
  names: {
    105600: '泰拉瑞亚',
    250900: '以撒的结合：重生',
    282070: '这是我的战争',
    289070: '文明 6',
    367520: '空洞骑士',
    413150: '星露谷物语',
    413410: '弹丸论破：希望的学园与绝望高中生',
    413420: '弹丸论破2：再见绝望学园',
    424840: '小小梦魇',
    555950: '绝对绝望少女',
    578080: '绝地求生',
    582010: '怪物猎人：世界',
    646570: '杀戮尖塔',
    648100: '人狼村之谜',
    668630: '三色绘恋',
    774171: '喵斯快跑',
    787480: '逆转裁判123 成步堂精选集',
    837470: '捣蛋鹅',
    914710: '猫咪斗恶龙 2',
    1030300: '空洞骑士：丝之歌',
    1145360: '哈迪斯',
    1158850: '大逆转裁判',
    1172470: 'Apex 英雄',
    1174180: '荒野大镖客 2',
    1241700: 'There is no game: Jam Edition 2015',
    1281930: 'tModLoader',
    1568590: '鹅鸭杀',
    1659040: '杀手：暗杀世界',
    2187220: '逆转裁判456 王泥喜精选集',
    2868840: '杀戮尖塔2',
    3246682148: '十三机兵防卫圈',
  },
  entries: [
    {
      id: 648100,
      playtime: 34,
      lastPlayed: 1783680050,
      cover: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/648100/header.jpg?t=1726532443',
    },
    {
      id: 1903340,
      playtime: 1884,
      lastPlayed: 1767974400,
      cover: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1903340/b3cb63bf5aa3ffd7790310e4361050c368569314/header_schinese.jpg?t=1794930905',
    },
    {
      id: 2187220,
      playtime: 301,
      lastPlayed: 1791496580,
      cover: 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2187220/header_schinese.jpg?t=1791439477',
    },
    {
      id: 3246682148,
      playtime: 1505,
      lastPlayed: 1794969221,
      kind: 'shortcut',
      name: '十三机兵防卫圈',
      cover: 'data/steam/covers/3246682148.jpg',
      link: 'https://zh.wikipedia.org/wiki/十三机兵防卫圈',
    },
  ],
  hidden: [
    616720, // Live2DViewerEX
    431960, // Wallpaper Engine
  ],
}
