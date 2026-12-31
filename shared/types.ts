export interface QueriedTarget {
  label: string;
  page: number;
  x: number;
  y: number;
}

export interface QueriedRef {
  kind: "ref";
  target: {
    type: string;
    label: string;
  };
  fromPage: number;
  fromX: number;
  fromY: number;
}

export interface QueriedPageCount {
  func: "metadata";
  value: number;
  label: "page-count";
}

export interface QueriedHeading {
  level: number;
  title: string;
  label: string | null;
  page: number;
  x: number;
  y: number;
}

export interface Note {
  id: string;
  title: string;
  file_path: string;
  date: string | null;
  tags: string[];
}
