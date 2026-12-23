import { bossReference } from './boss-reference.mjs';
// Verified declarations. Member alternatives resolve per build; no guessed field offsets.
export const unityReference = {
  optionalFeatures: { boss: bossReference, saver: {"id":"battery-saver-1","methods":[{"assembly":"Emberfall.UI.dll","namespace":"Emberfall.UI","type":"UiRoot","name":"EnterBatterySaver","flags":134,"returns":"System.Void","args":[],"key":"UiRoot.EnterBatterySaver"}],"fields":{}} },
  "id": "boss-v2-saver-v1-dd1d2e",
  "methods": [
    {
      "assembly": "Unity.TextMeshPro.dll",
      "namespace": "TMPro",
      "type": "TMP_InputField",
      "name": "set_text",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.String"
        ]
      ],
      "key": "TMP:271"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "CharacterScreen",
      "name": "Enter",
      "flags": 129,
      "returns": "System.Void",
      "args": [],
      "key": "UI:9169"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "FieldFocus",
      "name": "Put",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "field",
          "TMPro.TMP_InputField"
        ],
        [
          "ask",
          "Emberfall.Rules.FocusAsk"
        ]
      ],
      "key": "UI:3824"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "LoginScreen",
      "name": "Submit",
      "flags": 129,
      "returns": "System.Void",
      "args": [],
      "key": "UI:9125"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "TurnInSpot",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ],
        [
          "spot",
          9926
        ]
      ],
      "key": "State:6552"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "QuestProgressOf",
      "flags": 134,
      "returns": "Emberfall.State.QuestProgress",
      "args": [
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "State:6562"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "StatusOf",
      "flags": 134,
      "returns": "Emberfall.State.QuestStatus",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ]
      ],
      "key": "State:6568"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "QuestBlocker",
      "flags": 134,
      "returns": "System.String",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ]
      ],
      "key": "State:6569"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "ReturnNpcOf",
      "flags": 150,
      "returns": "System.Int32",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ]
      ],
      "key": "State:6550"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "IsComplete",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "progress",
          "Emberfall.State.QuestProgress"
        ]
      ],
      "key": "State:6563"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Quests",
      "name": "Describe",
      "flags": 150,
      "returns": "System.String",
      "args": [
        [
          "o",
          "Emberfall.Rules.QuestObjective"
        ]
      ],
      "key": "Rules:9633"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "CountAt",
      "flags": 134,
      "returns": "System.Int32",
      "args": [
        [
          "progress",
          "Emberfall.State.QuestProgress"
        ],
        [
          "objective",
          "System.Int32"
        ]
      ],
      "key": "State:6579"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "ObjectiveDone",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ],
        [
          "progress",
          "Emberfall.State.QuestProgress"
        ],
        [
          "i",
          "System.Int32"
        ]
      ],
      "key": "State:6564"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_AutoAttack",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:5737"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_AutoMode",
      "flags": 2182,
      "returns": "Emberfall.State.AutoFightMode",
      "args": [],
      "key": "State:5739"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_AutoHunt",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:5743"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_AutoStand",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:5741"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "AutoQuickBox",
      "name": "Name",
      "flags": 145,
      "returns": "System.String",
      "args": [
        [
          "p",
          "Emberfall.State.AutoQuickPick"
        ]
      ],
      "key": "UI:739"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoQuick",
      "name": "Works",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "s",
          "Emberfall.State.GameSession"
        ],
        [
          "pick",
          "Emberfall.State.AutoQuickPick"
        ]
      ],
      "key": "State:120"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoPlay",
      "name": "get_Fighting",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:44"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoPlay",
      "name": "get_Avoiding",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:43"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoPlay",
      "name": "get_OneDone",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:49"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "set_AutoAttack",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ],
      "key": "State:5738"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "set_AutoMode",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "Emberfall.State.AutoFightMode"
        ]
      ],
      "key": "State:5740"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "set_AutoStand",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ],
      "key": "State:5742"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "set_AutoHunt",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ],
      "key": "State:5744"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_Width",
      "flags": 2182,
      "returns": "System.Int32",
      "args": [],
      "key": "State:14344"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_Height",
      "flags": 2182,
      "returns": "System.Int32",
      "args": [],
      "key": "State:14345"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_PixelWidth",
      "flags": 2182,
      "returns": "System.Int32",
      "args": [],
      "key": "State:14346"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_PixelHeight",
      "flags": 2182,
      "returns": "System.Int32",
      "args": [],
      "key": "State:14347"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_SolidKey",
      "flags": 2182,
      "returns": "System.Int64",
      "args": [],
      "key": "State:14331"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_WaterWalk",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": [],
      "key": "State:14337"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "WorldController",
      "name": "get_Player",
      "flags": 2182,
      "returns": "Emberfall.State.PlayerController",
      "args": [],
      "key": "State:14447"
    },
    {
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "WorldView",
      "name": "get_World",
      "flags": 2182,
      "returns": "Emberfall.State.WorldController",
      "args": [],
      "key": "World:401"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "PlayerController",
      "name": "Stop",
      "flags": 134,
      "returns": "System.Void",
      "args": [],
      "key": "State:14529"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "IsWalkable",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "tileX",
          "System.Int32"
        ],
        [
          "tileY",
          "System.Int32"
        ]
      ],
      "key": "State:14374"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "PlayerController",
      "name": "WalkToClick",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "x",
          "System.Single"
        ],
        [
          "y",
          "System.Single"
        ]
      ],
      "key": "State:14525"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameState",
      "name": "get_Monsters",
      "flags": 2182,
      "returns": [
        2446,
        "Emberfall.State.MonsterMap"
      ],
      "args": [],
      "key": "State:14014"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "SelectTarget",
      "flags": 134,
      "returns": "System.Void",
      "args": [
        [
          "monsterId",
          "System.Int32"
        ]
      ],
      "key": "State:4480"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_SelectedTarget",
      "flags": 2182,
      "returns": "System.Int32",
      "args": [],
      "key": "State:4460"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "NpcWithin",
      "flags": 129,
      "returns": "System.Boolean",
      "args": [
        [
          "type",
          "System.Int32"
        ],
        [
          "reach",
          "System.Single"
        ]
      ],
      "key": "State:3226"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "UiRoot",
      "name": "TalkTo",
      "flags": 131,
      "returns": "System.Void",
      "args": [
        [
          "npc",
          "Emberfall.State.NpcState"
        ]
      ],
      "key": "UI:304"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "PickNpc",
      "flags": 134,
      "returns": "System.Void",
      "args": [
        [
          "npc",
          "Emberfall.State.NpcState"
        ]
      ],
      "key": "State:5034"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "PlayerController",
      "name": "WalkToNpc",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "npc",
          "Emberfall.State.NpcState"
        ]
      ],
      "key": "State:14528"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "IsBossMonster",
      "flags": 129,
      "returns": "System.Boolean",
      "args": [
        [
          "m",
          "Emberfall.State.MonsterState"
        ]
      ],
      "key": "State:1293"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Npcs",
      "name": "Get",
      "flags": 150,
      "returns": "Emberfall.Rules.NpcDef",
      "args": [
        [
          "type",
          "System.Int32"
        ]
      ],
      "key": "Rules:8902"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameState",
      "name": "get_Ground",
      "flags": 2182,
      "returns": 6290,
      "args": [],
      "key": "State:14015"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_HerbNodes",
      "flags": 2182,
      "returns": 5199,
      "args": [],
      "key": "State:2973"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_MineNodesNow",
      "flags": 2177,
      "returns": 5219,
      "args": [],
      "key": "State:3023"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapModel",
      "name": "get_Exits",
      "flags": 2182,
      "returns": 5223,
      "args": [],
      "key": "State:14361"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_ShrineHere",
      "flags": 2182,
      "returns": "Emberfall.Rules.ShrineDef",
      "args": [],
      "key": "State:7080"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Realms",
      "name": "Name",
      "flags": 150,
      "returns": "System.String",
      "args": [
        [
          "rank",
          "System.Int32"
        ],
        [
          "shortStage",
          12752
        ]
      ],
      "key": "Rules:9820"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "StatRows",
      "flags": 134,
      "returns": 6722,
      "args": [],
      "key": "State:7594"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Quests",
      "name": "get_All",
      "flags": 2198,
      "returns": 5242,
      "args": [],
      "key": "Rules:9619"
    },
    {
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Quests",
      "name": "Get",
      "flags": 150,
      "returns": "Emberfall.Rules.QuestDef",
      "args": [
        [
          "id",
          "System.Int32"
        ]
      ],
      "key": "Rules:9620"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "ReturnLine",
      "flags": 134,
      "returns": "System.String",
      "args": [
        [
          "q",
          "Emberfall.Rules.QuestDef"
        ]
      ],
      "key": "State:6553"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "TalkQuests",
      "flags": 134,
      "returns": 6601,
      "args": [
        [
          "npcType",
          "System.Int32"
        ]
      ],
      "key": "State:6576"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "MapTravelCost",
      "flags": 134,
      "returns": "System.Int64",
      "args": [
        [
          "mapId",
          "System.Int32"
        ]
      ],
      "key": "State:9297"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "MapTravelBlocker",
      "flags": 134,
      "returns": "System.String",
      "args": [
        [
          "mapId",
          "System.Int32"
        ]
      ],
      "key": "State:9298"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "MapTravel",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "mapId",
          "System.Int32"
        ],
        [
          "khu",
          16103
        ],
        [
          "byHand",
          12752
        ]
      ],
      "key": "State:9299"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "MoveToShard",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "shard",
          "System.Int32"
        ]
      ],
      "key": "State:7058"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "PeekShards",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "mapId",
          "System.Int32"
        ]
      ],
      "key": "State:7073"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "NavUi",
      "name": "Go",
      "flags": 150,
      "returns": "System.Void",
      "args": [
        [
          "ui",
          "Emberfall.UI.UiRoot"
        ],
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "UI:7482"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "QuestTravelOffered",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "State:6554"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "QuestTravelBlocker",
      "flags": 134,
      "returns": "System.String",
      "args": [
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "State:6555"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "NavUi",
      "name": "QuestTravelTip",
      "flags": 150,
      "returns": "System.String",
      "args": [
        [
          "ui",
          "Emberfall.UI.UiRoot"
        ],
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "UI:7484"
    },
    {
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "NavUi",
      "name": "QuestTravel",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "ui",
          "Emberfall.UI.UiRoot"
        ],
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "UI:7483"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "AcceptQuest",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "State:6580"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "TurnInQuest",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "questId",
          "System.Int32"
        ]
      ],
      "key": "State:6591"
    },
    {
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "WorldNav",
      "name": "get_Navigator",
      "flags": 2182,
      "returns": "Emberfall.State.QuestNavigator",
      "args": [],
      "key": "World:9084"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MapNpcList",
      "name": "TargetOf",
      "flags": 150,
      "returns": "Emberfall.State.QuestTarget",
      "args": [
        [
          "s",
          "Emberfall.State.GameSession"
        ],
        [
          "npc",
          "Emberfall.State.NpcState"
        ],
        [
          "name",
          "System.String"
        ]
      ],
      "key": "State:14407"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "QuestNavigator",
      "name": "Start",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "t",
          "Emberfall.State.QuestTarget"
        ],
        [
          "why",
          10021
        ]
      ],
      "key": "State:14556"
    },
    {
      "key": "Rules:6547",
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "Items",
      "name": "Get",
      "flags": 150,
      "returns": "Emberfall.Rules.ItemDef",
      "args": [
        [
          "id",
          "System.Int32"
        ]
      ]
    },
    {
      "key": "Rules:3143",
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "GearRoll",
      "name": "Encode",
      "flags": 134,
      "returns": "System.String",
      "args": []
    },
    {
      "key": "Rules:3631",
      "assembly": "Emberfall.Rules.dll",
      "namespace": "Emberfall.Rules",
      "type": "GearTipText",
      "name": "Build",
      "flags": 150,
      "returns": "System.String",
      "args": [
        [
          "def",
          "Emberfall.Rules.ItemDef"
        ],
        [
          "roll",
          "Emberfall.Rules.GearRoll"
        ],
        [
          "rank",
          "System.Int32"
        ],
        [
          "worn",
          3999
        ],
        [
          "ranges",
          "System.Boolean"
        ],
        [
          "wornRed",
          4001
        ]
      ]
    },
    {
      "key": "State:2761",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "WornRoll",
      "flags": 134,
      "returns": "Emberfall.Rules.GearRoll",
      "args": [
        [
          "slot",
          "Emberfall.Rules.EquipSlot"
        ]
      ]
    },
    {
      "key": "State:417",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "Equip",
      "flags": 134,
      "returns": "System.Boolean",
      "args": [
        [
          "index",
          "System.Int32"
        ]
      ]
    },
    {
      "key": "State:816",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "get_AutoRevive",
      "flags": 2182,
      "returns": "System.Boolean",
      "args": []
    },
    {
      "key": "State:817",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "set_AutoRevive",
      "flags": 2182,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ]
    },
    {
      "key": "State:1758",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "GameSession",
      "name": "ReviveInVillage",
      "flags": 134,
      "returns": "System.Void",
      "args": []
    },
    {
      "key": "World:4303",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "DialogueTypingPref",
      "name": "get_On",
      "flags": 2198,
      "returns": "System.Boolean",
      "args": []
    },
    {
      "key": "World:4304",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "DialogueTypingPref",
      "name": "set_On",
      "flags": 2198,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ]
    },
    {
      "key": "World:7945",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "SoundPrefs",
      "name": "get_WeatherOn",
      "flags": 2198,
      "returns": "System.Boolean",
      "args": []
    },
    {
      "key": "World:7946",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "SoundPrefs",
      "name": "set_WeatherOn",
      "flags": 2198,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ]
    },
    {
      "key": "World:7951",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "SoundPrefs",
      "name": "get_MuteHidden",
      "flags": 2198,
      "returns": "System.Boolean",
      "args": []
    },
    {
      "key": "World:7952",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "SoundPrefs",
      "name": "set_MuteHidden",
      "flags": 2198,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ]
    },
    {
      "key": "World:8779",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "WeatherPrefs",
      "name": "get_Flash",
      "flags": 2198,
      "returns": "System.Boolean",
      "args": []
    },
    {
      "key": "World:8780",
      "assembly": "Emberfall.World.dll",
      "namespace": "Emberfall.World",
      "type": "WeatherPrefs",
      "name": "set_Flash",
      "flags": 2198,
      "returns": "System.Void",
      "args": [
        [
          "value",
          "System.Boolean"
        ]
      ]
    },
    {
      "key": "UI:6660",
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "InventoryWindow",
      "name": "UseLikeRightClick",
      "flags": 147,
      "returns": "System.Void",
      "args": [
        [
          "ui",
          "Emberfall.UI.UiRoot"
        ],
        [
          "stack",
          "Emberfall.State.ItemStack"
        ]
      ]
    },
    {
      "key": "UI:6464",
      "assembly": "Emberfall.UI.dll",
      "namespace": "Emberfall.UI",
      "type": "ImeBridge",
      "name": "EfImeText",
      "flags": 8337,
      "returns": "System.String",
      "args": []
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoQuick",
      "name": "Apply",
      "flags": 150,
      "returns": "System.Void",
      "args": [
        [
          "s",
          "Emberfall.State.GameSession"
        ],
        [
          "pick",
          "Emberfall.State.AutoQuickPick"
        ]
      ],
      "key": "State:autoQuickApply"
    },
    {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoQuick",
      "name": "Lit",
      "flags": 150,
      "returns": "System.Boolean",
      "args": [
        [
          "s",
          "Emberfall.State.GameSession"
        ],
        [
          "pick",
          "Emberfall.State.AutoQuickPick"
        ]
      ],
      "key": "State:autoQuickLit"
    }
  ],
  "fields": {
    "GameSession": [
      "<State>k__BackingField",
      "<ShardIndex>k__BackingField",
      "tpArrays"
    ],
    "GameState": [
      "Phase",
      "Player",
      "Map",
      "Npcs",
      "Others",
      "ChangingMap",
      "Characters"
    ],
    "UiRoot": [
      "session",
      "world",
      "<TalkingType>k__BackingField",
      "login",
      "characters",
      "shownPhase"
    ],
    "MapState": [
      "Id",
      "Name",
      "Model"
    ],
    "PlayerState": [
      "Id",
      "Name",
      "Rank",
      "Gold",
      "Tuvi",
      "X",
      "Y",
      "Hp",
      "MaxHp",
      "Mp",
      "MaxMp",
      "Dead",
      "Bag",
      "Equipped"
    ],
    "MonsterState": [
      "Id",
      "Name",
      "Hp",
      "MaxHp",
      "Rank",
      "Elite"
    ],
    "RemotePlayer": [
      "Id",
      "Name",
      "X",
      "Y",
      "Hp",
      "MaxHp",
      "Rank",
      "Dead"
    ],
    "NpcState": [
      "Type",
      "TileX",
      "TileY"
    ],
    "NpcDef": [
      "Name",
      "Role"
    ],
    "QuestDef": [
      "Id",
      "Title",
      "Kind",
      "Giver",
      "Objectives"
    ],
    "HerbNode": [
      "Index",
      "Def",
      "X",
      "Y"
    ],
    "GroundItem": [
      "Id",
      "X",
      "Y"
    ],
    "TeleportArray": [
      "Id",
      "MapId",
      "TileX",
      "TileY"
    ],
    "WorldView": [
      "<Auto>k__BackingField"
    ],
    "AutoPlay": [
      "targetId"
    ],
    "LoginScreen": [
      "account",
      "password"
    ],
    "TMP_InputField": [
      "m_Text",
      "m_AllowInput"
    ],
    "ItemStack": [
      "Id",
      "Cell",
      "Count",
      "Bound",
      "Locked",
      "Quality",
      "Gear"
    ],
    "ItemDef": [
      "Name",
      "Description",
      "Slot",
      "Kind",
      "Rank",
      "Weapon",
      "Price"
    ]
  },
  "enums": {
    "autoQuickPicks": {
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "AutoQuickPick"
    }
  },
  "memberAlternatives": [
    {
      "key": "MonsterState.X",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MonsterState",
      "field": "X",
      "getter": {
        "key": "member:MonsterState.X",
        "assembly": "Emberfall.State.dll",
        "namespace": "Emberfall.State",
        "type": "MonsterState",
        "name": "get_X",
        "flags": 2182,
        "returns": "System.Single",
        "args": []
      }
    },
    {
      "key": "MonsterState.Y",
      "assembly": "Emberfall.State.dll",
      "namespace": "Emberfall.State",
      "type": "MonsterState",
      "field": "Y",
      "getter": {
        "key": "member:MonsterState.Y",
        "assembly": "Emberfall.State.dll",
        "namespace": "Emberfall.State",
        "type": "MonsterState",
        "name": "get_Y",
        "flags": 2182,
        "returns": "System.Single",
        "args": []
      }
    }
  ]
};
