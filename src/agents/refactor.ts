// 重构 Agent - 根据审查结果生成重构方案
// 核心逻辑：违规分类、方案生成、长链推理

export interface RefactorPlan {
  filePath: string;
  type: 'extract' | 'rename' | 'move' | 'rewrite' | 'delete';
  description: string;
  diff: string;
  risk: 'low' | 'medium' | 'high';
  dependencies: string[];
}

export class RefactorAgent {
  async generatePlan(
    reviewResults: any[],
    repoContext: string[]
  ): Promise<RefactorPlan[]> {
    const plans: RefactorPlan[] = [];
    
    // 按严重程度分组
    const grouped = this.groupBySeverity(reviewResults);
    
    // 处理严重问题
    for (const result of grouped.error) {
      const plan = await this.createPlanForIssue(result, repoContext);
      plans.push(plan);
    }
    
    // 处理警告
    for (const result of grouped.warning) {
      // 评估自动修复可行性
      if (await this.canAutoFix(result)) {
        const plan = await this.createPlanForIssue(result, repoContext);
        plan.risk = 'low';
        plans.push(plan);
      }
    }
    
    return this.deduplicateAndOrder(plans);
  }

  private groupBySeverity(results: any[]) {
    const grouped: any = { error: [], warning: [], info: [] };
    for (const r of results) {
      grouped[r.severity]?.push(r);
    }
    return grouped;
  }

  private async createPlanForIssue(
    issue: any,
    context: string[]
  ): Promise<RefactorPlan> {
    // 基于上下文生成精准的重构方案
    const plan: RefactorPlan = {
      filePath: issue.filePath,
      type: 'rewrite',
      description: `修复 ${issue.filePath}:${issue.lineStart} 的规范问题`,
      diff: `--- a/${issue.filePath}\n+++ b/${issue.filePath}\n@@ -${issue.lineStart},${issue.lineEnd} +${issue.lineStart},${issue.lineEnd} @@\n${issue.suggestion}`,
      risk: 'medium',
      dependencies: issue.contextChain || []
    };
    
    // 根据错误类型调整策略
    if (issue.ruleId === 'MISSING_TYPE') {
      plan.type = 'rewrite';
      plan.risk = 'low';
      plan.description = `为 ${issue.filePath}:${issue.lineStart} 添加类型注解`;
    } else if (issue.ruleId === 'UNUSED_IMPORT') {
      plan.type = 'delete';
      plan.risk = 'low';
    }
    
    return plan;
  }

  private async canAutoFix(issue: any): Promise<boolean> {
    // 判断是否可以自动修复
    const autoFixableRules = ['UNUSED_IMPORT', 'LONG_LAMBDA'];
    return autoFixableRules.includes(issue.ruleId);
  }

  private deduplicateAndOrder(plans: RefactorPlan[]): RefactorPlan[] {
    // 去重并按风险排序
    const seen = new Set<string>();
    return plans
      .filter(p => {
        const key = `${p.filePath}:${p.description}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => {
        const riskOrder = { high: 0, medium: 1, low: 2 };
        return riskOrder[a.risk] - riskOrder[b.risk];
      });
  }
}
