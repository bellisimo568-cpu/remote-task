import {
  AppWindow,
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  Music,
  Presentation,
} from "lucide-react";

const GROUPS = [
  {
    label: "Folder",
    Icon: Folder,
    tone: "text-[hsl(var(--chart-3))]",
    exts: [],
  },
  {
    label: "App",
    Icon: AppWindow,
    tone: "text-[hsl(var(--chart-5))]",
    exts: ["exe", "msi", "bat", "cmd", "com", "lnk", "appref-ms", "jar", "url"],
  },
  {
    label: "Image",
    Icon: FileImage,
    tone: "text-[hsl(var(--chart-2))]",
    exts: ["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "ico", "heic", "tif", "tiff", "psd", "raw"],
  },
  {
    label: "Video",
    Icon: Film,
    tone: "text-[hsl(var(--chart-4))]",
    exts: ["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "mpg", "mpeg"],
  },
  {
    label: "Audio",
    Icon: Music,
    tone: "text-[hsl(var(--chart-1))]",
    exts: ["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma", "opus"],
  },
  {
    label: "Archive",
    Icon: FileArchive,
    tone: "text-[hsl(var(--chart-3))]",
    exts: ["zip", "rar", "7z", "tar", "gz", "iso", "cab"],
  },
  {
    label: "Spreadsheet",
    Icon: FileSpreadsheet,
    tone: "text-[hsl(var(--chart-2))]",
    exts: ["xls", "xlsx", "xlsm", "csv", "ods"],
  },
  {
    label: "Slides",
    Icon: Presentation,
    tone: "text-[hsl(var(--chart-4))]",
    exts: ["ppt", "pptx", "odp"],
  },
  {
    label: "Document",
    Icon: FileText,
    tone: "text-foreground",
    exts: ["pdf", "doc", "docx", "txt", "rtf", "odt", "md", "log", "ini", "cfg", "json", "xml", "yml", "yaml"],
  },
  {
    label: "Code",
    Icon: FileCode,
    tone: "text-[hsl(var(--chart-5))]",
    exts: ["js", "ts", "jsx", "tsx", "py", "ps1", "c", "cpp", "cs", "java", "html", "css", "sh", "sql", "php"],
  },
];

const OTHER = { label: "File", Icon: File, tone: "text-muted-foreground" };

export function fileMeta(name = "", isDir = false) {
  if (isDir) return GROUPS[0];
  const dot = String(name).lastIndexOf(".");
  if (dot < 0) return OTHER;
  const ext = String(name).slice(dot + 1).toLowerCase();
  return GROUPS.find((g) => g.exts.includes(ext)) || { ...OTHER, label: ext.toUpperCase() };
}