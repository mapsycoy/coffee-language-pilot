// Transcribed from the supplied SCA/WCR V.2 wheel PDF. Colors are screen approximations.
// Source: https://atlanticspecialtycoffee.com/wp-content/uploads/SCA_TasterWheel_English_8.5x11.pdf
// Keep the original team vocabulary in data/terms.json intact; this is the wheel's display taxonomy.
const term=(id,color,label,korean)=>({id:'flavor-'+id,color,label,korean});
const group=(label,korean,color,children)=>({label,korean,color,children});
export const WHEEL_REFERENCE=[
  group('Floral','꽃향','#df147c',[
    term('black-tea','#9c7684'),
    group('Floral','꽃향','#dc699b',[
      term('chamomile','#f2ac19'),term('rose','#e95a7b'),term('jasmine','#f3f2bd')
    ])
  ]),
  group('Fruity','과일향','#e41c29',[
    group('Berry','베리류','#dc4e57',[
      term('blackberry','#340c1e'),term('raspberry','#dc2d6b'),term('blueberry','#7168a7'),term('strawberry','#e52e3d')
    ]),
    group('Dried Fruit','말린 과일','#c64d57',[term('raisin','#a63e5a'),term('prune','#963361')]),
    group('Other Fruit','기타 과일','#f56849',[
      term('coconut','#d69b44'),term('cherry','#e83355'),term('pomegranate','#ed6365'),term('pineapple','#f8ad26'),
      term('grape','#a4be3e'),term('apple','#62ac58'),term('peach','#f19764'),term('pear','#b9ae40')
    ]),
    group('Citrus Fruit','감귤류','#f7a820',[
      term('grapefruit','#ee785f'),term('orange','#ed782d'),term('lemon','#f7e51d'),term('lime','#86b53f')
    ])
  ]),
  group('Sour/Fermented','신맛·발효향','#edc10a',[
    group('Sour','신맛','#dec60d',[
      term('sour-aromatics','#a9b537'),term('acetic-acid','#b4c58b'),term('butyric-acid','#d4b749'),
      term('isovaleric-acid','#91b34b'),term('citric-acid','#f2e92d'),term('malic-acid','#bec038')
    ]),
    group('Alcohol/Fermented','알코올·발효향','#b4a039',[
      term('winey','#8e2255'),term('whiskey','#b14f3e'),term('fermented','#c5a844'),term('overripe','#8d6d36')
    ])
  ]),
  group('Green/Vegetative','풋내·식물성','#258743',[
    term('olive-oil','#9da844'),term('raw','#819c3e'),
    group('Green/Vegetative','풋내·식물성','#46a557',[
      term('under-ripe','#b6cf40','Under-ripe','덜 익은'),term('peapod','#55b34e'),term('fresh','#16a45a'),
      term('dark-green','#147d4d'),term('vegetative','#5ca86b'),term('hay-like','#b7b94a'),term('herb-like','#92c03e')
    ]),
    term('beany','#79a392')
  ]),
  group('Other','기타','#05a6b7',[
    group('Papery/Musty','종이·곰팡내','#a3b5b6',[
      term('stale','#a0a4a2'),term('cardboard','#b7ad70'),term('papery','#f2f2dc'),term('woody','#916810'),
      term('moldy-damp','#a19c72'),term('musty-dusty','#d4cba1'),term('musty-earthy','#b7a63f'),term('animalic','#aeb0a1'),
      term('meaty-brothy','#d78b76','Meaty Brothy','고기·육수향'),term('phenolic','#dc687b','Phenolic','페놀향')
    ]),
    group('Chemical','화학적 향미','#7bbcc6',[
      term('bitter','#7ba18d'),term('salty','#dae7df'),term('medicinal','#9ebccc'),
      term('petroleum','#20b6c4'),term('skunky','#638582'),term('rubber','#171717')
    ])
  ]),
  group('Roasted','로스팅 향','#c9472e',[
    term('pipe-tobacco','#d8b66b'),term('tobacco','#d0af62'),
    group('Burnt','탄 향','#bf8a60',[
      term('acrid','#b1a23b'),term('ashy','#a2b4ac'),term('smoky','#aa8b42'),term('brown-roast','#8b4a12')
    ]),
    group('Cereal','곡물','#dcb15d',[term('grain','#b99d79'),term('malt','#e7a567')])
  ]),
  group('Spices','향신료','#ae1e41',[
    term('pungent','#855a68'),term('pepper','#c84643'),
    group('Brown Spice','갈색 향신료','#af4f5b',[
      term('anise','#d1a137'),term('nutmeg','#94313c'),term('cinnamon','#e58b37'),term('clove','#ae7764')
    ])
  ]),
  group('Nutty/Cocoa','견과류·코코아','#a18472',[
    group('Nutty','견과류','#c18c67',[term('peanuts','#d1b424'),term('hazelnut','#9d5733'),term('almond','#d4b298')]),
    group('Cocoa','코코아','#bd8951',[term('chocolate','#712717'),term('dark-chocolate','#39090c')])
  ]),
  group('Sweet','단맛','#ed673a',[
    group('Brown Sugar','갈색 설탕','#d25b5b',[
      term('molasses','#3b1016'),term('maple-syrup','#ac341e'),term('caramelized','#d99b32'),term('honey','#e66f2d')
    ]),
    term('vanilla','#f3a18d'),term('vanillin','#ef9b94'),term('overall-sweet','#e97780'),
    term('sweet-aromatics','#c95e65','Sweet Aromatics','달콤한 향')
  ])
];
