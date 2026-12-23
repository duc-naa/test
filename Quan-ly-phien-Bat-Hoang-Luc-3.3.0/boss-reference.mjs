// Read-only boss declarations verified against public build a026b4ffbf72.
export const bossReference = {
  "id": "boss-runtime-2",
  "methods": [
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "EventsWindow",
      "name": "BossKhus",
      "flags": 145,
      "returns": "System.Int64",
      "args": [
        [
          "r",
          "Emberfall.State.EventBossRow"
        ]
      ],
      "key": "EventsWindow.BossKhus"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_OnlineBossDps",
      "flags": 2182,
      "returns": "Emberfall.State.BossDpsView",
      "args": [],
      "key": "GameSession.get_OnlineBossDps"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "EventBossRows",
      "flags": 134,
      "returns": 6336,
      "args": [],
      "key": "GameSession.EventBossRows"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "SuppressRankOf",
      "flags": 134,
      "returns": "System.Int32",
      "args": [
        [
          "m",
          "Emberfall.State.MonsterState"
        ]
      ],
      "key": "GameSession.SuppressRankOf"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "EventBossRow",
      "name": "get_Key",
      "flags": 2182,
      "returns": "System.String",
      "args": [],
      "key": "EventBossRow.get_Key"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Bosses",
      "name": "RealmBound",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "def",
          "Emberfall.Rules.BossDef"
        ]
      ],
      "key": "Bosses.RealmBound"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Bosses",
      "name": "RealmsOver",
      "flags": 150,
      "returns": "System.Int32",
      "args": [
        [
          "def",
          "Emberfall.Rules.BossDef"
        ],
        [
          "playerRank",
          "System.Int32"
        ],
        [
          "bossRank",
          "System.Int32"
        ]
      ],
      "key": "Bosses.RealmsOver"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Bosses",
      "name": "OverRealm",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "def",
          "Emberfall.Rules.BossDef"
        ],
        [
          "playerRank",
          "System.Int32"
        ],
        [
          "bossRank",
          16539
        ]
      ],
      "key": "Bosses.OverRealm"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Bosses",
      "name": "ThienDaoFactor",
      "flags": 150,
      "returns": "System.Double",
      "args": [
        [
          "def",
          "Emberfall.Rules.BossDef"
        ],
        [
          "playerRank",
          "System.Int32"
        ],
        [
          "bossRank",
          16539
        ]
      ],
      "key": "Bosses.ThienDaoFactor"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "EventsWindow",
      "name": "BossName",
      "flags": 145,
      "returns": "System.String",
      "args": [
        [
          "r",
          "Emberfall.State.EventBossRow"
        ]
      ],
      "key": "EventsWindow.BossName"
    }
  ],
  "fields": {
    "EventBossRow": [
      "State",
      "Def",
      "Start",
      "End",
      "Next",
      "MapId",
      "Live",
      "King"
    ],
    "BossDef": [
      "Type",
      "Name",
      "Rank"
    ],
    "BossInfo": [
      "MonsterId",
      "MapId",
      "Hp",
      "MaxHp",
      "Khus"
    ],
    "BossInstance": [
      "monster",
      "Khus"
    ],
    "BossDpsView": [
      "MonsterId",
      "Type",
      "Top",
      "Mine",
      "Qualifies"
    ],
    "BossDpsRow": [
      "Name",
      "Damage"
    ]
  },
  "enums": {
    "bossEventStates": {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "EventBossState"
    }
  }
};
