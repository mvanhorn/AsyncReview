/**
 * API key and GitHub token management - handles env vars, CLI flags, and interactive prompts
 */

import inquirer from 'inquirer';
import chalk from 'chalk';

// Environment variable LiteLLM reads for each provider whose key we can check.
const PROVIDER_KEY_VARS: Record<string, string> = {
    gemini: 'GEMINI_API_KEY',
    openai: 'OPENAI_API_KEY',
    anthropic: 'ANTHROPIC_API_KEY',
};

function usesGemini(model?: string): boolean {
    // No model means the default Gemini model.
    return !model || model.startsWith('gemini-') || model.startsWith('gemini/');
}

export async function getApiKey(cliApiKey?: string, model?: string): Promise<string | undefined> {
    // 1. Check --api flag first (highest priority)
    if (cliApiKey) {
        return cliApiKey;
    }

    // 2. A prompted key is only ever passed on as GEMINI_API_KEY, so only Gemini
    //    models can use it. Other providers read their own variable through LiteLLM
    //    (and local ones such as ollama need none), so they are never prompted.
    if (!usesGemini(model)) {
        const provider = model!.split('/')[0];
        const keyVar = PROVIDER_KEY_VARS[provider];
        if (keyVar && !process.env[keyVar]) {
            console.log(chalk.yellow(`\n⚠️  ${keyVar} is not set; ${model} will likely fail to authenticate.\n`));
        }
        return undefined;
    }

    if (process.env.GEMINI_API_KEY) {
        return undefined;
    }

    // 3. No API key found - prompt user
    console.log(chalk.yellow('\n⚠️  No Gemini API key found.\n'));
    console.log(chalk.dim('You can set it via:'));
    console.log(chalk.dim('  • --api <key> flag'));
    console.log(chalk.dim('  • GEMINI_API_KEY environment variable'));
    console.log(chalk.dim('  • or pick another provider with --model (e.g. openai/gpt-4o with OPENAI_API_KEY)\n'));

    const answers = await inquirer.prompt([
        {
            type: 'password',
            name: 'apiKey',
            message: 'Enter your Gemini API key:',
            mask: '•',
            validate: (input: string) => {
                if (!input || input.trim().length === 0) {
                    return 'API key is required';
                }
                return true;
            },
        },
    ]);

    return answers.apiKey;
}

export async function getGitHubToken(cliToken?: string, requireToken: boolean = true): Promise<string> {
    const { spawnSync } = await import('child_process');

    // 1. Check --github-token flag first (highest priority)
    if (cliToken) {
        return cliToken;
    }

    // 2. Check environment variable
    const envToken = process.env.GITHUB_TOKEN;
    if (envToken) {
        return envToken;
    }

    // 3. Try to get token from GitHub CLI (gh auth token)
    try {
        const result = spawnSync('gh', ['auth', 'token'], {
            encoding: 'utf-8',
            timeout: 5000,
        });
        if (result.status === 0 && result.stdout.trim()) {
            const ghToken = result.stdout.trim();
            // Silently use the token from gh CLI
            return ghToken;
        }
    } catch {
        // gh CLI not available or not authenticated
    }

    // 4. If not required, return empty string (for public repos that don't need code search)
    if (!requireToken) {
        return '';
    }

    // 5. No token found but required - prompt user
    console.log(chalk.yellow('\n⚠️  No GitHub token found.\n'));
    console.log(chalk.dim('A GitHub token is required for the SEARCH_CODE feature.'));
    console.log(chalk.dim('You can set it via:'));
    console.log(chalk.dim('  • gh auth login (recommended - GitHub CLI)'));
    console.log(chalk.dim('  • --github-token <token> flag'));
    console.log(chalk.dim('  • GITHUB_TOKEN environment variable\n'));

    const answers = await inquirer.prompt([
        {
            type: 'password',
            name: 'githubToken',
            message: 'Enter your GitHub token:',
            mask: '•',
            validate: (input: string) => {
                if (!input || input.trim().length === 0) {
                    return 'GitHub token is required for code search';
                }
                return true;
            },
        },
    ]);

    return answers.githubToken;
}
