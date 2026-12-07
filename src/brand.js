// Dados da marca Ian Modding: paleta e links.
// Para trocar um link, edite a lista LINKS abaixo.

const BRAND_COLORS = [
  { label: 'Verde', hex: '#B8F900', detail: 'A cor da marca. Frente do logo em fundo escuro' },
  { label: 'Verde escuro', hex: '#6F9A00', detail: 'Profundidade do logo verde' },
  { label: 'Verde médio', hex: '#7FA800', detail: 'Profundidade do logo em fundo verde' },
  { label: 'Cinza', hex: '#8E958B', detail: 'Profundidade do logo em fundo claro' },
  { label: 'Preto', hex: '#10140E', detail: 'Fundo da marca. Frente do logo em fundo claro ou verde' }
];

// `icon` é o nome de um ícone do VS Code (https://code.visualstudio.com/api/references/icons-in-labels).
const LINKS = [
  { label: 'YouTube', url: 'https://www.youtube.com/@ianmodding', icon: 'device-camera-video' },
  { label: 'Instagram', url: 'https://www.instagram.com/ian_modding', icon: 'heart' },
  { label: 'GitHub', url: 'https://github.com/ianmodding', icon: 'github' },
  { label: 'Site', url: 'https://ianmodding.vercel.app/', icon: 'globe' }
];

module.exports = { BRAND_COLORS, LINKS };
