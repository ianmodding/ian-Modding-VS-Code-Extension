// Dados da marca Ian Modding: paleta e links.
// Para trocar um link, edite a lista LINKS abaixo.

const BRAND_COLORS = [
  { label: 'Verde', hex: '#B8F900', detail: 'A cor da marca. Frente do logo em fundo escuro' },
  { label: 'Verde escuro', hex: '#6F9A00', detail: 'Profundidade do logo verde' },
  { label: 'Verde médio', hex: '#7FA800', detail: 'Profundidade do logo em fundo verde' },
  { label: 'Cinza', hex: '#8E958B', detail: 'Profundidade do logo em fundo claro' },
  { label: 'Preto', hex: '#10140E', detail: 'Fundo da marca. Frente do logo em fundo claro ou verde' }
];

// TODO: coloque aqui os seus links de verdade.
// `icon` é o nome de um ícone do VS Code (https://code.visualstudio.com/api/references/icons-in-labels).
const LINKS = [
  { label: 'YouTube', url: 'https://youtube.com/@SEU_CANAL', icon: 'device-camera-video' },
  { label: 'Discord', url: 'https://discord.gg/SEU_CONVITE', icon: 'comment-discussion' },
  { label: 'Instagram', url: 'https://instagram.com/SEU_USUARIO', icon: 'heart' },
  { label: 'GitHub', url: 'https://github.com/SEU_USUARIO', icon: 'github' },
  { label: 'Site', url: 'https://SEU_SITE.com', icon: 'globe' }
];

module.exports = { BRAND_COLORS, LINKS };
