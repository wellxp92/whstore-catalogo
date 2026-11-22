import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const contractPath = path.join(root, 'arch-contract.json');
const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));

function walkFiles(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

const allSrcFiles = walkFiles(path.join(root, 'src'), ['.ts', '.tsx']);
const violations = [];

for (const rule of contract.rules) {
  let targetFiles = allSrcFiles;
  if (rule.sourceGlob.startsWith('src/{components,pages,context}')) {
    targetFiles = allSrcFiles.filter((f) => {
      const rel = path.relative(root, f).replace(/\\/g, '/');
      return (
        rel.startsWith('src/components/') ||
        rel.startsWith('src/pages/') ||
        rel.startsWith('src/context/')
      );
    });
  } else if (rule.sourceGlob === 'src/components/*.tsx') {
    targetFiles = allSrcFiles.filter((f) => {
      const rel = path.relative(root, f).replace(/\\/g, '/');
      return /^src\/components\/[^/]+\.tsx$/.test(rel);
    });
  }

  for (const file of targetFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pat of rule.forbiddenPatterns) {
      const regex = new RegExp(pat, 'g');
      if (regex.test(content)) {
        violations.push({
          ruleId: rule.id,
          file: path.relative(root, file),
          pattern: pat,
        });
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Architectural contract violations found:');
  for (const v of violations) {
    console.error(` - [${v.ruleId}] ${v.file} matched /${v.pattern}/`);
  }
  process.exit(1);
}

console.log(`Arch-contract check passed (${contract.rules.length} rules verified across ${allSrcFiles.length} files).`);
