import {
  isEditTool,
  isPatchTool,
  isShellTool,
  isSubagentTool,
  isWriteTool,
  normalizeToolName,
  opencodeNamespaceTool,
} from '@/lib/opencode/tools';

export {
  getFileExtension,
  getImageMimeType,
  hasFileVersionsDiff,
  isArchiveFile,
  isAudioFile,
  isBinaryFile,
  isDataFile,
  isDelimitedTableFile,
  isDrawioFile,
  isExcalidrawFile,
  isFontFile,
  isImageFile,
  isMermaidFile,
  isNotebookFile,
  isOfficePreviewFile,
  isPdfFile,
  isSvgFile,
  isVideoFile,
  looksLikeBinaryText,
} from './toolHelpers.fileTypes';

export function normalizeToolLabelKey(toolName: string): string {
  const trimmed = toolName.trim().toLowerCase();
  if (!trimmed) return '';

  let key = trimmed.replace(/:\d+$/, '');

  const dotParts = key.split('.').filter(Boolean);
  if (dotParts.length > 1) key = dotParts[dotParts.length - 1] ?? key;

  return key.replace(/_+/g, '-');
}

export function getToolLabelColorVar(toolName: string, neutral = 'var(--tools-title)'): string {
  const key = normalizeToolLabelKey(toolName);
  const fallback = `var(--tools-label-default, ${neutral})`;
  return key ? `var(--tools-label-${key}, ${fallback})` : fallback;
}

const readInputPath = (input: Record<string, unknown> | undefined): string | null => {
  const value = input?.path ?? input?.filePath ?? input?.file_path ?? input?.sourcePath;
  return typeof value === 'string' && value.length > 0 ? value : null;
};

export interface ToolMetadata {
  displayName: string;
  icon?: string;
  outputLanguage?: string;
  inputFields?: {
    key: string;
    label: string;
    type: 'command' | 'file' | 'pattern' | 'text' | 'code';
    language?: string;
  }[];
  category: 'file' | 'search' | 'code' | 'system' | 'ai' | 'web';
}

const OPENCHAMBER_TOOL_NAMES: [string, string][] = [
  ['openchamber', 'OpenChamber'],
  ['openchamber_schedule', 'OpenChamber Schedule'],
  ['openchamber_web', 'OpenChamber Web'],
  ['openchamber_memory', 'OpenChamber Memory'],
  ['openchamber_knowledge', 'OpenChamber Knowledge'],
  ['openchamber_notify', 'OpenChamber Notify'],
  ['openchamber_usage', 'OpenChamber Usage'],
  ['openchamber_render', 'OpenChamber Render'],
  ['openchamber_image', 'OpenChamber Image'],
  ['openchamber_secret', 'OpenChamber Secret'],
  ['openchamber_workflow', 'OpenChamber Workflow'],
  ['openchamber_terminal', 'OpenChamber Terminal'],
  ['openchamber_actions', 'OpenChamber Project Actions'],
];

const TOOL_METADATA: Record<string, ToolMetadata> = {

  read: {
    displayName: 'Read File',
    category: 'file',
    outputLanguage: 'auto',
    inputFields: [
      { key: 'path', label: 'File Path', type: 'file' },
      { key: 'offset', label: 'Start Line', type: 'text' },
      { key: 'limit', label: 'Lines to Read', type: 'text' }
    ]
  },
  write: {
    displayName: 'Write File',
    category: 'file',
    outputLanguage: 'auto',
    inputFields: [
      { key: 'path', label: 'File Path', type: 'file' },
      { key: 'content', label: 'Content', type: 'code' }
    ]
  },
  edit: {
    displayName: 'Edit File',
    category: 'file',
    outputLanguage: 'diff',
    inputFields: [
      { key: 'path', label: 'File Path', type: 'file' },
      { key: 'oldString', label: 'Find', type: 'code' },
      { key: 'newString', label: 'Replace', type: 'code' },
      { key: 'replaceAll', label: 'Replace All', type: 'text' }
    ]
  },
  patch: {
    displayName: 'Apply Patch',
    category: 'file',
    outputLanguage: 'diff',
    inputFields: [
      { key: 'patchText', label: 'Patch', type: 'code', language: 'diff' }
    ]
  },

  execute: {
    displayName: 'Script',
    category: 'code',
    outputLanguage: 'json',
    inputFields: [
      { key: 'code', label: 'Script', type: 'code', language: 'javascript' }
    ]
  },

  shell: {
    displayName: 'Shell',
    category: 'system',
    outputLanguage: 'text',
    inputFields: [
      { key: 'command', label: 'Command', type: 'command', language: 'bash' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'timeout', label: 'Timeout (ms)', type: 'text' },
      { key: 'background', label: 'Background', type: 'text' }
    ]
  },

  grep: {
    displayName: 'Search Files',
    category: 'search',
    outputLanguage: 'text',
    inputFields: [
      { key: 'pattern', label: 'Pattern', type: 'pattern' },
      { key: 'path', label: 'Directory', type: 'file' },
      { key: 'include', label: 'Include Pattern', type: 'pattern' },
      { key: 'literal', label: 'Literal Match', type: 'text' },
      { key: 'caseSensitive', label: 'Case Sensitive', type: 'text' }
    ]
  },
  glob: {
    displayName: 'Find Files',
    category: 'search',
    outputLanguage: 'text',
    inputFields: [
      { key: 'pattern', label: 'Pattern', type: 'pattern' },
      { key: 'path', label: 'Directory', type: 'file' }
    ]
  },
  subagent: {
    displayName: 'Agent Task',
    category: 'ai',
    outputLanguage: 'markdown',
    inputFields: [
      { key: 'description', label: 'Task', type: 'text' },
      { key: 'prompt', label: 'Instructions', type: 'text' },
      { key: 'agent', label: 'Agent', type: 'text' }
    ]
  },

  webfetch: {
    displayName: 'Fetch URL',
    category: 'web',
    outputLanguage: 'auto',
    inputFields: [
      { key: 'url', label: 'URL', type: 'text' },
      { key: 'format', label: 'Format', type: 'text' },
      { key: 'timeout', label: 'Timeout', type: 'text' }
    ]
  },

   websearch: {
     displayName: 'Web Search',
     category: 'web',
     outputLanguage: 'markdown',
     inputFields: [
       { key: 'query', label: 'Search Query', type: 'text' },
       { key: 'numResults', label: 'Results Count', type: 'text' },
       { key: 'type', label: 'Search Type', type: 'text' }
     ]
   },
   codesearch: {
     displayName: 'Code Search',
     category: 'web',
     outputLanguage: 'markdown',
     inputFields: [
       { key: 'query', label: 'Search Query', type: 'text' },
       { key: 'tokensNum', label: 'Tokens', type: 'text' }
     ]
   },

   skill: {
     displayName: 'Load Skill',
     category: 'ai',
     outputLanguage: 'markdown',
     inputFields: [
       { key: 'id', label: 'Skill', type: 'text' }
     ]
   },
    question: {
       displayName: 'Question',
       category: 'ai',
       outputLanguage: 'text',
       inputFields: [
         { key: 'questions', label: 'Questions', type: 'code', language: 'json' }
       ]
     },

    todowrite: {
      displayName: 'Tasks',
      category: 'ai',
      outputLanguage: 'text',
      inputFields: []
    },

    ...Object.fromEntries(OPENCHAMBER_TOOL_NAMES.map(([name, displayName]) => [name, { displayName, category: 'system', outputLanguage: 'json', inputFields: [] }])),

    plan_enter: {
      displayName: 'Plan Mode',
      category: 'ai',
      outputLanguage: 'text',
      inputFields: []
    },

    plan_exit: {
      displayName: 'Build Mode',
      category: 'ai',
      outputLanguage: 'text',
      inputFields: []
    },

    StructuredOutput: {
      displayName: 'Structured Output',
      category: 'ai',
      outputLanguage: 'json',
      inputFields: []
    },

    structuredoutput: {
      displayName: 'Structured Output',
      category: 'ai',
      outputLanguage: 'json',
      inputFields: []
    }
  };

function formatUnknownToolDisplayName(toolName: string): string {
  return toolName
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());
}

const OPENCODE_NAMESPACE_METADATA: ToolMetadata = {
  displayName: 'OpenCode',
  category: 'system',
  outputLanguage: 'json',
  inputFields: []
};

export function getToolMetadata(toolName: string): ToolMetadata {
  if (toolName === 'opencode' || opencodeNamespaceTool(toolName)) return OPENCODE_NAMESPACE_METADATA;
  return TOOL_METADATA[toolName] || TOOL_METADATA[normalizeToolName(toolName)] || {
    displayName: formatUnknownToolDisplayName(toolName),
    category: 'system',
    outputLanguage: 'text',
    inputFields: []
  };
}

function isJsonOutput(output: string): boolean {
  try {
    JSON.parse(output);
    return true;
  } catch {
    return false;
  }
}

export function detectToolOutputLanguage(
  toolName: string,
  output: string,
  input?: Record<string, unknown>
): string {
  const metadata = getToolMetadata(toolName);

  if (metadata.outputLanguage === 'auto') {

    const filePath = readInputPath(input);
    if (filePath) {
      const language = getLanguageFromExtension(filePath);
      if (language) return language;
    }

    if (toolName === 'webfetch') {
      if ((output.trim().startsWith('{') || output.trim().startsWith('[')) && isJsonOutput(output)) {
        return 'json';
      }
      if (output.trim().startsWith('<')) {
        return 'html';
      }
      if (output.includes('```')) {
        return 'markdown';
      }
    }

    return 'text';
  }

  return metadata.outputLanguage || 'text';
}

export function getLanguageFromExtension(filePath: string): string | null {
  const ext = filePath.split('.').pop()?.toLowerCase();
  
  const filename = filePath.split('/').pop()?.toLowerCase() || '';
  const filenameMap: Record<string, string> = {
    'dockerfile': 'dockerfile',
    'makefile': 'makefile',
    'gnumakefile': 'makefile',
    'cmakelists.txt': 'cmake',
    'gemfile': 'ruby',
    'rakefile': 'ruby',
    'podfile': 'ruby',
    'vagrantfile': 'ruby',
    'guardfile': 'ruby',
    'brewfile': 'ruby',
    'fastfile': 'ruby',
    'appfile': 'ruby',
    'matchfile': 'ruby',
    'pluginfile': 'ruby',
    'scanfile': 'ruby',
    'snapfile': 'ruby',
    '.gitignore': 'text',
    '.gitattributes': 'text',
    '.gitmodules': 'ini',
    '.editorconfig': 'ini',
    '.npmrc': 'ini',
    '.yarnrc': 'yaml',
    '.prettierrc': 'json',
    '.eslintrc': 'json',
    '.babelrc': 'json',
    '.browserslistrc': 'text',
    'tsconfig.json': 'jsonc',
    'jsconfig.json': 'jsonc',
    '.env': 'bash',
    '.env.local': 'bash',
    '.env.development': 'bash',
    '.env.production': 'bash',
    '.env.test': 'bash',
    'procfile': 'yaml',
    'codeowners': 'text',
    'package-lock.json': 'json',
    'composer.lock': 'json',
    'yarn.lock': 'yaml',
    'pnpm-lock.yaml': 'yaml',
    'cargo.lock': 'toml',
    'poetry.lock': 'toml',
    'gemfile.lock': 'ruby',
    'pubspec.lock': 'yaml',
    'packages.lock.json': 'json',
    'bun.lockb': 'text',
    'bun.lock': 'json',
  };
  
  if (filenameMap[filename]) {
    return filenameMap[filename];
  }

  const languageMap: Record<string, string> = {
    'js': 'javascript',
    'jsx': 'jsx',
    'ts': 'typescript',
    'tsx': 'tsx',
    'mjs': 'javascript',
    'cjs': 'javascript',
    'mts': 'typescript',
    'cts': 'typescript',

    'html': 'html',
    'htm': 'html',
    'xhtml': 'html',
    'vue': 'html',
    'svelte': 'html',
    'astro': 'html',
    'ejs': 'html',
    'cshtml': 'html',
    'razor': 'html',
    'jsp': 'html',
    'gohtml': 'html',
    'tmpl': 'html',
    'hbs': 'handlebars',
    'handlebars': 'handlebars',
    'mustache': 'handlebars',
    'njk': 'twig',
    'jinja': 'twig',
    'jinja2': 'twig',
    'j2': 'twig',
    'nunjucks': 'twig',
    'twig': 'twig',
    'liquid': 'liquid',
    'css': 'css',
    'scss': 'scss',
    'sass': 'sass',
    'less': 'less',
    'styl': 'stylus',
    'stylus': 'stylus',
    'pcss': 'css',
    'postcss': 'css',

    'json': 'json',
    'jsonc': 'json',
    'json5': 'json',
    'jsonl': 'json',
    'ndjson': 'json',
    'geojson': 'json',
    'webmanifest': 'json',
    'code-workspace': 'json',
    'har': 'json',
    'ipynb': 'json',
    'gltf': 'json',
    'tfstate': 'json',
    'tsbuildinfo': 'json',
    'yaml': 'yaml',
    'yml': 'yaml',
    'toml': 'toml',
    'xml': 'xml',
    'xsl': 'xml',
    'xslt': 'xml',
    'xsd': 'xml',
    'dtd': 'xml',
    'plist': 'xml',
    'svg': 'xml',
    'rss': 'xml',
    'atom': 'xml',
    'xaml': 'xml',
    'csproj': 'xml',
    'vbproj': 'xml',
    'fsproj': 'xml',
    'props': 'xml',
    'targets': 'xml',
    'nuspec': 'xml',
    'resx': 'xml',
    'wxs': 'xml',
    'storyboard': 'xml',
    'xib': 'xml',
    'ini': 'ini',
    'cfg': 'ini',
    'conf': 'ini',
    'config': 'ini',
    'properties': 'properties',
    'service': 'ini',
    'desktop': 'ini',
    'env': 'bash',
    'csv': 'text',
    'tsv': 'text',

    'py': 'python',
    'pyw': 'python',
    'pyx': 'python',
    'pxd': 'python',
    'pxi': 'python',
    'pyi': 'python',
    'gyp': 'python',
    'gypi': 'python',
    'bzl': 'python',

    'rb': 'ruby',
    'erb': 'erb',
    'rake': 'ruby',
    'gemspec': 'ruby',
    'ru': 'ruby',
    'podspec': 'ruby',
    'thor': 'ruby',
    'jbuilder': 'ruby',
    'rabl': 'ruby',
    'builder': 'ruby',

    'php': 'php',
    'phtml': 'php',
    'php3': 'php',
    'php4': 'php',
    'php5': 'php',
    'php7': 'php',
    'phps': 'php',
    'tpl': 'php',
    'ctp': 'php',
    'phpt': 'php',
    'inc': 'php',
    'blade.php': 'php',

    'java': 'java',
    'kt': 'kotlin',
    'kts': 'kotlin',
    'scala': 'scala',
    'sc': 'scala',
    'groovy': 'groovy',
    'gradle': 'groovy',
    'gvy': 'groovy',
    'gy': 'groovy',
    'gsh': 'groovy',

    'c': 'c',
    'h': 'c',
    'cpp': 'cpp',
    'cc': 'cpp',
    'cxx': 'cpp',
    'c++': 'cpp',
    'hpp': 'cpp',
    'hxx': 'cpp',
    'hh': 'cpp',
    'h++': 'cpp',
    'ino': 'cpp',
    'm': 'objectivec',
    'mm': 'objectivec',

    'cs': 'csharp',
    'csx': 'csharp',
    'cake': 'csharp',
    'fs': 'fsharp',
    'fsx': 'fsharp',
    'fsi': 'fsharp',
    'vb': 'vbnet',

    'go': 'go',
    'mod': 'go',
    'sum': 'text',

    'rs': 'rust',

    'swift': 'swift',

    'dart': 'dart',

    'lua': 'lua',

    'pl': 'perl',
    'pm': 'perl',
    'pod': 'perl',
    't': 'perl',

    'r': 'r',
    'R': 'r',
    'rmd': 'markdown',
    'rnw': 'r',

    'jl': 'julia',

    'hs': 'haskell',
    'lhs': 'haskell',

    'ex': 'elixir',
    'exs': 'elixir',
    'eex': 'html',
    'heex': 'html',
    'leex': 'html',
    'erl': 'erlang',
    'hrl': 'erlang',

    'clj': 'clojure',
    'cljs': 'clojure',
    'cljc': 'clojure',
    'edn': 'clojure',

    'lisp': 'lisp',
    'cl': 'lisp',
    'el': 'lisp',
    'scm': 'scheme',
    'ss': 'scheme',
    'rkt': 'scheme',

    'ml': 'ocaml',
    'mli': 'ocaml',
    're': 'reason',
    'rei': 'reason',

    'nim': 'nim',
    'nims': 'nim',
    'nimble': 'nim',

    'zig': 'zig',

    'v': 'v',
    'vsh': 'v',

    'cr': 'crystal',

    'd': 'd',
    'di': 'd',

    'sh': 'bash',
    'bash': 'bash',
    'zsh': 'bash',
    'fish': 'bash',
    'ksh': 'bash',
    'csh': 'bash',
    'tcsh': 'bash',
    'ps1': 'powershell',
    'psm1': 'powershell',
    'psd1': 'powershell',
    'bat': 'batch',
    'cmd': 'batch',

    'sql': 'sql',
    'psql': 'sql',
    'plsql': 'sql',
    'mysql': 'sql',
    'pgsql': 'sql',
    'sqlite': 'sql',

    'graphql': 'graphql',
    'gql': 'graphql',

    'sol': 'solidity',

    'asm': 'nasm',
    's': 'nasm',
    'S': 'nasm',

    'nix': 'nix',

    'tf': 'hcl',
    'tfvars': 'hcl',
    'hcl': 'hcl',

    'dockerignore': 'text',

    'pp': 'puppet',

    'tex': 'latex',
    'latex': 'latex',
    'sty': 'latex',
    'cls': 'latex',
    'bib': 'bibtex',
    'bst': 'bibtex',

    'md': 'markdown',
    'mdx': 'markdown',
    'markdown': 'markdown',
    'mdown': 'markdown',
    'mkd': 'markdown',
    'rst': 'text',
    'adoc': 'asciidoc',
    'asciidoc': 'asciidoc',
    'org': 'text',
    'txt': 'text',
    'text': 'text',
    'rtf': 'text',

    'vim': 'vim',
    'vimrc': 'vim',

    'mk': 'makefile',

    'cmake': 'cmake',

    'diff': 'diff',
    'patch': 'diff',



    'prisma': 'prisma',

    'proto': 'protobuf',

    'thrift': 'thrift',

    'wat': 'wasm',
    'wast': 'wasm',



    'glsl': 'glsl',
    'vert': 'glsl',
    'frag': 'glsl',
    'geom': 'glsl',
    'comp': 'glsl',
    'hlsl': 'hlsl',
    'fx': 'hlsl',
    'cg': 'cg',
    'shader': 'glsl',

    'htaccess': 'apacheconf',
    'nginx': 'nginx',

    'kubeconfig': 'yaml',

    'ansible': 'yaml',
  };

  return languageMap[ext || ''] || null;
}

export function formatToolInput(input: Record<string, unknown>, toolName: string): string {
  if (!input) return '';

  const getString = (key: string): string | null => {
    const val = input[key];
    return typeof val === 'string' ? val : (typeof val === 'number' ? String(val) : null);
  };

  if (isShellTool(toolName)) {
    const cmd = getString('command');
    if (cmd) return cmd;
  }

  if (isSubagentTool(toolName)) {
    const prompt = getString('prompt');
    if (prompt) return prompt;
    const desc = getString('description');
    if (desc) return desc;
  }

  if (isPatchTool(toolName) && typeof input === 'object') {
    const patchText = getString('patchText') || getString('patch_text') || getString('patch');
    if (patchText) {
      return patchText;
    }
  }

  if (isEditTool(toolName) && typeof input === 'object') {
    const filePath = readInputPath(input);
    if (filePath) {
      return `File path: ${filePath}`;
    }
  }

  if (isWriteTool(toolName) && typeof input === 'object') {

    const content = getString('content');
    if (content) {
      return content;
    }
  }

  if (typeof input === 'object') {
    const entries = Object.entries(input)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => {

        const formattedKey = key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')
          .toLowerCase()
          .replace(/^./, str => str.toUpperCase());

        let formattedValue = value;
        if (typeof value === 'object') {
          formattedValue = JSON.stringify(value, null, 2);
        } else if (typeof value === 'boolean') {
          formattedValue = value ? 'Yes' : 'No';
        }

        return `${formattedKey}: ${formattedValue}`;
      });

    return entries.join('\n');
  }

  return String(input);
}
