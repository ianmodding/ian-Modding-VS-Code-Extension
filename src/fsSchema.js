// Estrutura dos XMLs de Farming Simulator usada pelo autocompletar.
// Cada elemento diz quais filhos e atributos ele aceita.
//
//   children: { nomeDoFilho: definição }
//   attrs:    { atributo: { values?: [...], node?: true, doc? } }
//             node: true = o valor é um nome de nó do i3dMapping
//   required: atributos que já entram ao completar a tag
//   empty:    true = tag sem conteúdo (<tag ... />)
//   body:     conteúdo inicial (snippet) entre as tags
//   langs:    'text' | 'cdata' = filhos são idiomas
//   doc:      descrição que aparece na lista

// Idiomas do FS (código da tag). Os 4 primeiros aparecem no topo da lista.
const LANGS = [
  ['en', 'Inglês'], ['de', 'Alemão'], ['fr', 'Francês'], ['br', 'Português (Brasil)'],
  ['es', 'Espanhol'], ['it', 'Italiano'], ['pl', 'Polonês'], ['ru', 'Russo'],
  ['pt', 'Português (Portugal)'], ['nl', 'Holandês'], ['cz', 'Tcheco'], ['hu', 'Húngaro'],
  ['tr', 'Turco'], ['jp', 'Japonês'], ['kr', 'Coreano'], ['cs', 'Chinês simplificado'],
  ['ct', 'Chinês tradicional'], ['ro', 'Romeno'], ['da', 'Dinamarquês'], ['fi', 'Finlandês'],
  ['no', 'Norueguês'], ['sv', 'Sueco'], ['uk', 'Ucraniano'], ['ea', 'Espanhol (América Latina)']
];
const MAIN_LANGS = ['en', 'de', 'fr', 'br'];

const BOOL = ['true', 'false'];
const text = (doc, body = '$1') => ({ body, doc });
const langText = (doc) => ({ langs: 'text', doc });
const langCdata = (doc) => ({ langs: 'cdata', doc });
const node = (doc) => ({ node: true, doc });

const area3 = (doc, extraAttrs = {}) => ({
  empty: true,
  doc,
  required: ['startNode', 'widthNode', 'heightNode'],
  attrs: { startNode: node(), widthNode: node(), heightNode: node(), ...extraAttrs }
});
const area2 = (doc) => ({
  empty: true,
  doc,
  required: ['startNode', 'endNode'],
  attrs: { startNode: node(), endNode: node() }
});

const soundTemplate = (doc) => ({
  empty: true,
  doc,
  required: ['linkNode', 'template'],
  attrs: { linkNode: node(), template: { values: ['slidingGateMetalLoop', 'slidingGateMetalOpen', 'slidingGateMetalClose'] } }
});

const animatedObject = {
  doc: 'Objeto animado (portão, porta...)',
  required: ['saveId'],
  attrs: { saveId: { doc: 'Id único para salvar o estado' } },
  children: {
    animation: {
      required: ['duration'],
      attrs: { duration: { doc: 'Duração em segundos' } },
      children: {
        part: {
          required: ['node'],
          attrs: { node: node('Nó que se move') },
          children: {
            keyFrame: {
              empty: true,
              required: ['time'],
              attrs: {
                time: { values: ['0.0', '1.0'], doc: 'Momento da animação (0 a 1)' },
                translation: { doc: 'Posição x y z' },
                rotation: { doc: 'Rotação x y z em graus' },
                scale: { doc: 'Escala x y z' },
                visibility: { values: BOOL }
              }
            }
          }
        }
      }
    },
    controls: {
      empty: true,
      required: ['triggerNode', 'posAction', 'posText', 'negText'],
      attrs: {
        triggerNode: node('Trigger que o jogador entra para usar'),
        posAction: { values: ['ACTIVATE_HANDTOOL', 'ACTIVATE_OBJECT'] },
        negAction: { values: ['ACTIVATE_HANDTOOL', 'ACTIVATE_OBJECT'] },
        posText: { values: ['action_openGate', 'action_openDoor'] },
        negText: { values: ['action_closeGate', 'action_closeDoor'] }
      }
    },
    sounds: {
      children: {
        moving: soundTemplate('Som enquanto move'),
        posEnd: soundTemplate('Som ao terminar de abrir'),
        negEnd: soundTemplate('Som ao terminar de fechar')
      }
    }
  }
};

const MOD_DESC = {
  doc: 'Descrição do mod',
  required: ['descVersion'],
  attrs: { descVersion: { values: ['111'] } },
  children: {
    author: text('Autor do mod'),
    version: text('Versão (ex.: 1.0.0.0)', '${1:1.0.0.0}'),
    title: langText('Título do mod'),
    description: langCdata('Descrição do mod'),
    iconFilename: text('Ícone do mod (.dds)', 'icon_${1:Nome}.dds'),
    multiplayer: { empty: true, required: ['supported'], attrs: { supported: { values: BOOL } } },
    storeItems: {
      doc: 'Itens que aparecem na loja',
      children: {
        storeItem: { empty: true, required: ['xmlFilename'], attrs: { xmlFilename: { doc: 'Caminho do XML do item' } } }
      }
    },
    extraSourceFiles: {
      doc: 'Scripts Lua do mod',
      children: {
        sourceFile: { empty: true, required: ['filename'], attrs: { filename: {} } }
      }
    },
    l10n: {
      doc: 'Textos traduzidos ($l10n_...)',
      children: {
        text: {
          required: ['name'],
          attrs: { name: { doc: 'Nome do texto (usado como $l10n_nome)' } },
          langs: 'text'
        }
      }
    }
  }
};

const PLACEABLE = {
  doc: 'Item colocável (construção)',
  required: ['type'],
  attrs: {
    type: { values: ['simplePlaceable', 'objectStorage', 'silo', 'husbandryAnimals', 'productionPoint'] },
    'xmlns:xsi': {},
    'xsi:noNamespaceSchemaLocation': {}
  },
  children: {
    storeData: {
      doc: 'Dados da loja',
      children: {
        name: langText('Nome na loja'),
        functions: { children: { function: text('Função (ex.: $l10n_function_garage)') } },
        image: text('Imagem da loja (.dds)', 'Store/store_${1:Nome}.dds'),
        price: text('Preço'),
        dailyUpkeep: text('Manutenção diária'),
        lifetime: text('Vida útil', '${1:1000}'),
        rotation: text('Rotação', '${1:0}'),
        brand: text('Marca', '${1:None}'),
        species: text('Espécie', '${1:PLACEABLE}'),
        category: text('Categoria da loja', '${1|sheds,storages,silos,animalpens,productionPoints,placeableMisc|}'),
        brush: {
          children: {
            type: text('Tipo do pincel', '${1:placeable}'),
            category: text('Categoria do pincel', '${1:buildings}'),
            tab: text('Aba do pincel')
          }
        },
        storeIconRendering: {
          children: {
            settings: { empty: true, required: ['cameraXRot', 'cameraYRot'], attrs: { cameraXRot: {}, cameraYRot: {} } }
          }
        },
        vertexBufferMemoryUsage: text(),
        indexBufferMemoryUsage: text(),
        textureMemoryUsage: text(),
        audioMemoryUsage: text(),
        instanceVertexBufferMemoryUsage: text(),
        instanceIndexBufferMemoryUsage: text()
      }
    },
    base: {
      children: {
        filename: text('Arquivo i3d', 'I3D/${1:Nome}.i3d'),
        boughtWithFarmland: text('Comprado junto com o terreno', '${1|false,true|}'),
        canBeRenamed: text('Pode ser renomeado', '${1|true,false|}')
      }
    },
    placement: {
      attrs: { useRandomYRotation: { values: BOOL }, useManualYRotation: { values: BOOL } },
      children: {
        testAreas: { children: { testArea: area2('Área testada ao colocar') } },
        sounds: {
          children: {
            place: { empty: true, required: ['template'], attrs: { template: { values: ['smallImp', 'medImp', 'largeImp'] } } }
          }
        }
      }
    },
    clearAreas: { children: { clearArea: area3('Área limpa (remove árvores, etc.)') } },
    leveling: {
      attrs: {
        requireLeveling: { values: BOOL },
        maxSmoothDistance: {},
        maxSlope: {},
        maxEdgeAngle: {}
      },
      children: {
        levelAreas: {
          children: {
            levelArea: area3('Área nivelada', { groundType: { values: ['asphalt', 'concrete', 'gravel', 'dirt', 'grass'] } })
          }
        }
      }
    },
    indoorAreas: { children: { indoorArea: area3('Área coberta (sem chuva)') } },
    tipOcclusionUpdateAreas: { children: { tipOcclusionUpdateArea: area2() } },
    ai: { children: { updateAreas: { children: { updateArea: area2('Área atualizada para a IA') } } } },
    dynamicallyLoadedParts: {
      children: {
        dynamicallyLoadedPart: {
          empty: true,
          required: ['node', 'linkNode', 'filename'],
          attrs: { node: {}, linkNode: node(), filename: {} }
        }
      }
    },
    lights: {
      children: {
        sharedLight: {
          empty: true,
          required: ['filename', 'linkNode', 'groupIndex'],
          attrs: {
            filename: {
              values: [
                '$data/shared/assets/lights/rudolfHormann/light150.xml',
                '$data/shared/assets/lights/terraLed/spotlight20W.xml'
              ]
            },
            linkNode: node(),
            groupIndex: {}
          }
        },
        realLights: {
          children: {
            low: { children: { light: { empty: true, required: ['node', 'groupIndex'], attrs: { node: node(), groupIndex: {} } } } },
            high: { children: { light: { empty: true, required: ['node', 'groupIndex'], attrs: { node: node(), groupIndex: {} } } } }
          }
        },
        group: {
          required: ['name', 'triggerNode'],
          attrs: { name: { values: ['$l10n_action_placeableLightShed'] }, triggerNode: node() },
          children: {
            sounds: {
              children: {
                toggle: {
                  empty: true,
                  required: ['template'],
                  attrs: { template: { values: ['lizardFloodLight'] }, innerRadius: {}, outerRadius: {}, volumeScale: {} }
                }
              }
            }
          }
        }
      }
    },
    animatedObjects: { doc: 'Portões, portas e outras animações', children: { animatedObject } },
    i3dMappings: {
      children: {
        i3dMapping: { empty: true, required: ['id', 'node'], attrs: { id: {}, node: { doc: 'Caminho do nó no i3d (ex.: 0>6|1)' } } }
      }
    }
  }
};

const ROOTS = { modDesc: MOD_DESC, placeable: PLACEABLE };

module.exports = { ROOTS, LANGS, MAIN_LANGS };
