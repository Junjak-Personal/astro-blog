export interface BlogFrontMatter {
  id?: string;
  title: string;
  created: Date;
  tags?: string[];
  category: string;
  thumbnail?: string;
  updated?: Date;
}

export interface ProjectInfo {
  title: string;
  duration: string;
  techStacks?: string[];
  thumbnail?: string;
  description?: string;
}

export type StringKeyType<T> = {
  [key: string]: T;
};

export interface TechIconType {
  /** 두 주소를 모두 렌더링하고 표시는 CSS(.dark)가 정한다. 테마 공용 아이콘은 두 값이 같다 */
  iconUrl: { light: string; dark: string };
  techName: string;
}
