import { InventoryCategory } from '../types';

export interface CatalogPresetItem {
  id: string;
  name: string;
  category: InventoryCategory;
  defaultQuantity: number;
  defaultCondition?: string;
}

export const INVENTORY_CATEGORIES: InventoryCategory[] = [
  'Móveis',
  'Eletrodomésticos',
  'Eletrônicos',
  'Caixas',
  'Objetos Decorativos',
  'Utensílios',
  'Outros',
];

export const CONDITION_OPTIONS: string[] = [
  'Bom estado de conservação',
  'Embalado e protegido pela equipe TNK',
  'Com pequeno risco superficial',
  'Avaria preexistente registrada na coleta',
  'Item frágil — atenção redobrada',
  'Desmontado para transporte',
];

export const OCCURRENCE_TYPE_LABELS: Record<string, string> = {
  item_nao_localizado: 'Item não localizado',
  item_danificado: 'Item danificado',
  avaria: 'Avaria',
  quantidade_divergente: 'Quantidade divergente',
  outra: 'Outra situação',
};

export const INVENTORY_CATALOG: CatalogPresetItem[] = [
  // Móveis
  { id: 'cat_cama_casal', name: 'Cama de casal', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_cama_solteiro', name: 'Cama de solteiro', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_colchao_casal', name: 'Colchão de casal', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_colchao_solteiro', name: 'Colchão de solteiro', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_guarda_roupa', name: 'Guarda-roupa', category: 'Móveis', defaultQuantity: 1, defaultCondition: 'Desmontado para transporte' },
  { id: 'cat_comoda', name: 'Cômoda', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_sofa_3l', name: 'Sofá de 3 lugares', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_sofa_2l', name: 'Sofá de 2 lugares', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_poltrona', name: 'Poltrona', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_mesa_jantar', name: 'Mesa de jantar', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_cadeira_madeira', name: 'Cadeira de madeira', category: 'Móveis', defaultQuantity: 4 },
  { id: 'cat_rack_tv', name: 'Rack / Painel de TV', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_estante', name: 'Estante / Livreiro', category: 'Móveis', defaultQuantity: 1 },
  { id: 'cat_criado_mudo', name: 'Criado-mudo', category: 'Móveis', defaultQuantity: 2 },
  { id: 'cat_escrivaninha', name: 'Escrivaninha', category: 'Móveis', defaultQuantity: 1 },

  // Eletrodomésticos
  { id: 'cat_geladeira', name: 'Geladeira', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_fogao', name: 'Fogão', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_maquina_lavar', name: 'Máquina de lavar', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_microondas', name: 'Micro-ondas', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_freezer', name: 'Freezer', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_lava_loucas', name: 'Lava-louças', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_ar_condicionado', name: 'Ar-condicionado', category: 'Eletrodomésticos', defaultQuantity: 1 },
  { id: 'cat_purificador', name: 'Purificador / Bebedouro', category: 'Eletrodomésticos', defaultQuantity: 1 },

  // Eletrônicos
  { id: 'cat_tv', name: 'Televisão', category: 'Eletrônicos', defaultQuantity: 1, defaultCondition: 'Item frágil — atenção redobrada' },
  { id: 'cat_computador', name: 'Computador / Desktop', category: 'Eletrônicos', defaultQuantity: 1 },
  { id: 'cat_monitor', name: 'Monitor', category: 'Eletrônicos', defaultQuantity: 1 },
  { id: 'cat_soundbar', name: 'Caixa de som / Soundbar', category: 'Eletrônicos', defaultQuantity: 1 },
  { id: 'cat_impressora', name: 'Impressora', category: 'Eletrônicos', defaultQuantity: 1 },
  { id: 'cat_ventilador', name: 'Ventilador', category: 'Eletrônicos', defaultQuantity: 1 },

  // Caixas
  { id: 'cat_caixa_pequena', name: 'Caixa pequena', category: 'Caixas', defaultQuantity: 5 },
  { id: 'cat_caixa_media', name: 'Caixa média', category: 'Caixas', defaultQuantity: 5 },
  { id: 'cat_caixa_grande', name: 'Caixa grande', category: 'Caixas', defaultQuantity: 5 },
  { id: 'cat_caixa_roupas', name: 'Caixa cabideiro (roupas)', category: 'Caixas', defaultQuantity: 2 },
  { id: 'cat_caixa_frageis', name: 'Caixa de itens frágeis', category: 'Caixas', defaultQuantity: 2, defaultCondition: 'Item frágil — atenção redobrada' },

  // Objetos Decorativos
  { id: 'cat_quadro', name: 'Quadro decorativo', category: 'Objetos Decorativos', defaultQuantity: 1, defaultCondition: 'Item frágil — atenção redobrada' },
  { id: 'cat_espelho', name: 'Espelho', category: 'Objetos Decorativos', defaultQuantity: 1, defaultCondition: 'Item frágil — atenção redobrada' },
  { id: 'cat_vaso', name: 'Vaso decorativo', category: 'Objetos Decorativos', defaultQuantity: 1 },
  { id: 'cat_abajur', name: 'Abajur / Luminária', category: 'Objetos Decorativos', defaultQuantity: 1 },
  { id: 'cat_tapete', name: 'Tapete', category: 'Objetos Decorativos', defaultQuantity: 1 },

  // Utensílios
  { id: 'cat_jogo_panelas', name: 'Conjunto de panelas', category: 'Utensílios', defaultQuantity: 1 },
  { id: 'cat_aparelho_jantar', name: 'Aparelho de jantar / Louças', category: 'Utensílios', defaultQuantity: 1, defaultCondition: 'Item frágil — atenção redobrada' },
  { id: 'cat_utensilios_cozinha', name: 'Caixa de utensílios de cozinha', category: 'Utensílios', defaultQuantity: 1 },
  { id: 'cat_cristais', name: 'Taças e cristais', category: 'Utensílios', defaultQuantity: 1, defaultCondition: 'Item frágil — atenção redobrada' },

  // Outros
  { id: 'cat_bicicleta', name: 'Bicicleta', category: 'Outros', defaultQuantity: 1 },
  { id: 'cat_malas', name: 'Mala de viagem', category: 'Outros', defaultQuantity: 2 },
  { id: 'cat_ferramentas', name: 'Caixa de ferramentas', category: 'Outros', defaultQuantity: 1 },
  { id: 'cat_planta', name: 'Vaso com planta', category: 'Outros', defaultQuantity: 1 },
];
