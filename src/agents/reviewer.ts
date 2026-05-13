// 审查 Agent - 负责代码审查和规范检测
// 核心逻辑流：长链推理 + 跨文件上下文理解

export interface ReviewResult {
  filePath: string;
  lineStart: number;
  lineEnd: number;
  severity: 'error' | 'warning' | 'info';
  ruleId: string;
  message: string;
  suggestion: string;
  contextChain: string[];
}

export class ReviewAgent {
  private contextCache: Map<string, string[]> = new Map();

  async analyze(diff: string, repoContext: string[]): Promise<ReviewResult[]> {
    const results: ReviewResult[] = [];
    
    // Phase 1: Diff 解析与变更检测
    const changes = this.parseDiff(diff);
    
    for (const change of changes) {
      // Phase 2: 跨文件上下文链构建（长链推理核心）
      const chain = await this.buildContextChain(change, repoContext);
      
      // Phase 3: 规范违反检测
      const violations = await this.detectViolations(change, chain);
      
      // Phase 4: 影响范围评估
      for (const violation of violations) {
        const impact = await this.assessImpact(violation, chain);
        results.push({
          ...violation,
          contextChain: impact,
        });
      }
    }
    
    return results;
  }

  private parseDiff(diff: string): any[] {
    // 解析 Git diff 输出
    const files: any[] = [];
    const fileBlocks = diff.split('diff --git');
    
    for (const block of fileBlocks.slice(1)) {
      const lines = block.split('\n');
      const filePath = lines[0].split(' ')[1]?.replace('a/', '') || '';
      files.push({ filePath, content: lines.slice(3).join('\n') });
    }
    
    return files;
  }

  private async buildContextChain(
    change: any,
    repoContext: string[]
  ): Promise<string[]> {
    // 长链推理：分析相关文件的依赖关系
    const chain: string[] = [];
    const visited = new Set<string>();
    
    const dfs = (file: string, depth: number) => {
      if (depth > 3 || visited.has(file)) return;
      visited.add(file);
      chain.push(file);
      
      // 查找依赖文件（import/require 分析）
      const deps = repoContext.filter(f => 
        f.includes(file.replace('.ts', '')) || 
        f.includes(file.replace('.js', ''))
      );
      
      for (const dep of deps.slice(0, 3)) {
        dfs(dep, depth + 1);
      }
    };
    
    dfs(change.filePath, 0);
    return chain;
  }

  private async detectViolations(
    change: any,
    chain: string[]
  ): Promise<Omit<ReviewResult, 'contextChain'>[]> {
    // 基于规则的规范检测
    const violations: Omit<ReviewResult, 'contextChain'>[] = [];
    
    const lines = change.content.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;
      
      // 规则1: 未使用的导入
      if (line.match(/^\+.*import/) && !this.isImportUsed(line, change.content)) {
        violations.push({
          filePath: change.filePath,
          lineStart: lineNum,
          lineEnd: lineNum,
          severity: 'warning',
          ruleId: 'UNUSED_IMPORT',
          message: '未使用的导入声明',
          suggestion: `移除未使用的导入: ${line.trim()}`
        });
      }
      
      // 规则2: 缺少类型定义
      if (line.match(/^\+.*function\s+\w+\s*\(/) && !line.includes(':')) {
        violations.push({
          filePath: change.filePath,
          lineStart: lineNum,
          lineEnd: lineNum,
          severity: 'error',
          ruleId: 'MISSING_TYPE',
          message: '函数缺少返回类型定义',
          suggestion: '为函数添加返回类型注解'
        });
      }
      
      // 规则3: 过长的函数
      if (line.match(/^\+.*=>/) && line.length > 80) {
        violations.push({
          filePath: change.filePath,
          lineStart: lineNum,
          lineEnd: lineNum,
          severity: 'info',
          ruleId: 'LONG_LAMBDA',
          message: 'Lambda 表达式过长，建议提取为命名函数',
          suggestion: '将 lambda 提取为单独的函数定义'
        });
      }
    }
    
    return violations;
  }

  private isImportUsed(importLine: string, content: string): boolean {
    const match = importLine.match(/import\s+\{?\s*(\w+)\s*\}?/);
    if (!match) return true;
    const name = match[1];
    // 检查是否在代码中被引用
    return content.includes(name);
  }

  private async assessImpact(
    violation: Omit<ReviewResult, 'contextChain'>,
    chain: string[]
  ): Promise<string[]> {
    // 评估修改对上下游的影响
    const impact: string[] = [];
    
    for (const ctxFile of chain) {
      impact.push(`${ctxFile} 可能受此修改影响`);
    }
    
    return impact;
  }
}
