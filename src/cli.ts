import { Command } from 'commander';
import { AgentCoordinator, AgentCoordinatorConfig } from './index';

const program = new Command();

program
  .name('ai-code-review')
  .description('AI 代码规范审查助手 CLI')
  .version('1.0.0');

program
  .command('review')
  .description('审查指定 PR')
  .requiredOption('--repo <path>', '仓库路径 (owner/repo)')
  .requiredOption('--pr <number>', 'PR 编号')
  .option('--auto-fix', '启用自动修复', true)
  .option('--verbose', '详细输出', false)
  .action(async (options) => {
    const [owner, repo] = options.repo.split('/');
    
    const config: AgentCoordinatorConfig = {
      repoOwner: owner,
      repoName: repo,
      prNumber: parseInt(options.pr),
      autoFix: options.autoFix,
      verbose: options.verbose,
    };

    const coordinator = new AgentCoordinator(config);
    await coordinator.execute();
  });

program.parse(process.argv);
