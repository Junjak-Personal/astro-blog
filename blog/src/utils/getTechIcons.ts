import type { TechIconType } from '@/types/commonType';

const ICON_DIR = '/images/icon/tech-stack';

/** 테마별 파일(light/·dark/)이 따로 있는 아이콘 */
export function themedIcon(name: string, techName: string): TechIconType {
  return {
    techName,
    iconUrl: { light: `${ICON_DIR}/light/${name}.svg`, dark: `${ICON_DIR}/dark/${name}.svg` },
  };
}

/** 두 테마가 같은 파일을 쓰는 컬러 아이콘 */
export function sharedIcon(file: string, techName: string): TechIconType {
  const url = `${ICON_DIR}/${file}`;
  return { techName, iconUrl: { light: url, dark: url } };
}

const techIcons: Record<string, TechIconType> = {
  kotlin: themedIcon('kotlin', 'Kotlin'),
  dart: themedIcon('dart', 'Dart'),
  redis: themedIcon('redis', 'Redis'),
  storybook: themedIcon('storybook', 'Storybook'),
  pinia: themedIcon('pinia', 'Pinia'),
  esbuild: themedIcon('esbuild', 'esbuild'),
  sqlite: themedIcon('sqlite', 'SQLite'),
  fastapi: themedIcon('fastapi', 'FastAPI'),
  tauri: themedIcon('tauri', 'Tauri'),
  immer: themedIcon('immer', 'Immer'),
  claude: themedIcon('claude', 'Claude'),
  zustand: themedIcon('zustand', 'Zustand'),
  hermes: sharedIcon('hermes.svg', 'Hermes'),
  aws: themedIcon('aws', 'AWS'),
  terraform: sharedIcon('terraform.svg', 'Terraform'),
  chatgpt: themedIcon('chatgpt', 'ChatGPT'),
  rust: themedIcon('rust', 'Rust'),
  codex: themedIcon('codex', 'Codex'),
  mapbox: themedIcon('mapbox', 'Mapbox'),
  pnpm: themedIcon('pnpm', 'pnpm'),
  vitest: themedIcon('vitest', 'Vitest'),
  playwright: themedIcon('playwright', 'Playwright'),
  unocss: themedIcon('unocss', 'UnoCSS'),
  flask: themedIcon('flask', 'Flask'),
  amazonec2: themedIcon('amazonec2', 'Amazon EC2'),
  amazons3: themedIcon('amazons3', 'Amazon S3'),
  antdesign: themedIcon('antdesign', 'Ant Design'),
  astro: themedIcon('astro', 'Astro'),
  bun: themedIcon('bun', 'Bun'),
  chartdotjs: themedIcon('chartdotjs', 'Chart.js'),
  d3: themedIcon('d3', 'D3'),
  docker: themedIcon('docker', 'Docker'),
  express: themedIcon('express', 'Express'),
  flutter: themedIcon('flutter', 'Flutter'),
  framermotion: themedIcon('framer', 'Framer Motion'),
  githubactions: themedIcon('github', 'GitHub Actions'),
  gitlabcicd: themedIcon('gitlab', 'GitLab CI/CD'),
  graphql: themedIcon('graphql', 'GraphQL'),
  javascript: themedIcon('javascript', 'JavaScript'),
  mediapipe: themedIcon('mediapipe', 'MediaPipe'),
  mongodb: themedIcon('mongodb', 'MongoDB'),
  mysql: themedIcon('mysql', 'MySQL'),
  netlify: themedIcon('netlify', 'Netlify'),
  nextdotjs: themedIcon('nextdotjs', 'Next.js'),
  nginx: themedIcon('nginx', 'NGINX'),
  nodedotjs: themedIcon('nodedotjs', 'Node.js'),
  nodered: themedIcon('nodered', 'Node-RED'),
  npmworkspace: themedIcon('npm', 'Npm Workspace'),
  nuxt: themedIcon('nuxt', 'Nuxt.js'),
  pm2: themedIcon('pm2', 'PM2'),
  postgresql: themedIcon('postgresql', 'PostgreSQL'),
  python: themedIcon('python', 'Python'),
  react: themedIcon('react', 'React'),
  sass: themedIcon('sass', 'Sass'),
  slidev: themedIcon('slidev', 'Slidev'),
  socketdotio: themedIcon('socketdotio', 'Socket.io'),
  sonatypenexus: themedIcon('sonatype', 'Sonatype Nexus'),
  spring: themedIcon('spring', 'Spring'),
  swagger: themedIcon('swagger', 'Swagger Generation'),
  svelte: themedIcon('svelte', 'Svelte'),
  qwik: themedIcon('qwik', 'Qwik'),
  tailwindcss: themedIcon('tailwindcss', 'Tailwind CSS'),
  typescript: themedIcon('typescript', 'TypeScript'),
  unitywebgl: themedIcon('unity', 'Unity WebGL'),
  vite: themedIcon('vite', 'Vite'),
  viteplus: themedIcon('viteplus', 'Vite+'),
  vue: themedIcon('vuedotjs', 'Vue'),
  vuetify: themedIcon('vuetify', 'Vuetify'),
  webpack: themedIcon('webpack', 'Webpack'),
  wijmogrid: themedIcon('wijmo', 'Wijmo Grid'),
  yarn: themedIcon('yarn', 'Yarn'),
  threedotjs: themedIcon('threedotjs', 'Three.js'),
  framer: themedIcon('framer', 'Framer Motion'),
  claudecode: themedIcon('claudecode', 'Claude Code'),
  cloudflare: themedIcon('cloudflare', 'Cloudflare'),
  expo: themedIcon('expo', 'Expo'),
  gemma4: themedIcon('gemma4', 'Gemma 4'),
  leaflet: themedIcon('leaflet', 'Leaflet'),
  reactnative: themedIcon('reactnative', 'React Native'),
  shadcn: themedIcon('shadcn', 'shadcn/ui'),
  supabase: themedIcon('supabase', 'Supabase'),
};

function getTechIcons(techStacks: string[]): TechIconType[] {
  return techStacks.map((tech) => {
    return techIcons[tech.toLowerCase()] || { techName: tech, iconUrl: { light: '', dark: '' } };
  });
}

export default getTechIcons;
