import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearAllSaves, exportSaveToJson, kalainDb, useGameStore } from '../../state/index.ts';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorMessage: string;
  readonly exportStatus: string | null;
}

/**
 * 全局渲染崩溃兜底边界：
 * 当异常存档或意外渲染错误发生时避免整页白屏，提供「导出当前存档」「刷新重载」与「清空存档回标题页」逃生舱。
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    exportStatus: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Kalain ErrorBoundary]', error, info.componentStack);
  }

  private readonly handleExportRawSave = async () => {
    try {
      const state = useGameStore.getState().gameState;
      let content: string | null = null;
      let filename = 'kalain-emergency-save.json';
      if (state) {
        try {
          content = await exportSaveToJson(state);
          filename = `kalain-emergency-${state.player.name}-day${state.world.day}.json`;
        } catch {
          content = JSON.stringify(state, null, 2);
        }
      } else {
        const active = await kalainDb.saves.get('active_slot');
        const backup = await kalainDb.saves.get('backup_slot');
        const raw = active?.payload ?? backup?.payload ?? null;
        if (raw) {
          content = raw;
        }
      }

      if (!content) {
        this.setState({ exportStatus: '未检测到可导出的本地存档记录。' });
        return;
      }

      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.setState({ exportStatus: '已触发应急存档 JSON 下载。' });
    } catch (err) {
      this.setState({
        exportStatus: `导出失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  private readonly handleResetToTitle = async () => {
    try {
      await clearAllSaves(kalainDb);
    } finally {
      window.location.reload();
    }
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: '#171412',
          color: '#efe7d6',
          padding: 24,
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <div
          style={{
            maxWidth: 560,
            width: '100%',
            padding: '28px 30px',
            background: '#221c18',
            border: '1px solid rgba(212, 177, 106, 0.42)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
            display: 'grid',
            gap: 14,
          }}
        >
          <span
            style={{
              fontSize: '0.72rem',
              letterSpacing: '0.18em',
              color: '#d4b16a',
              textTransform: 'uppercase',
            }}
          >
            KALAIN CHRONICLE // RECOVERY SHIELD
          </span>
          <h1 style={{ margin: 0, fontSize: '1.35rem', color: '#f7ecd4' }}>
            界面渲染遭遇意外异常
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.7, color: '#cfc5b2' }}>
            系统已拦截本次崩溃以保护你的本地卷宗。建议先导出当前存档备份，再尝试刷新或重置回到标题页。
          </p>
          <pre
            style={{
              margin: 0,
              padding: '10px 12px',
              background: '#14110f',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#f295a2',
              fontSize: '0.78rem',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </pre>
          {this.state.exportStatus && (
            <div style={{ fontSize: '0.8rem', color: '#9ee0b8' }}>{this.state.exportStatus}</div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => void this.handleExportRawSave()}
              style={{
                padding: '9px 16px',
                background: '#8e2838',
                color: '#fdf7eb',
                border: '1px solid rgba(235, 198, 130, 0.5)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              导出应急存档 JSON
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '9px 16px',
                background: 'transparent',
                color: '#f2e6cf',
                border: '1px solid rgba(212, 177, 106, 0.45)',
                cursor: 'pointer',
              }}
            >
              刷新重载页面
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetToTitle()}
              style={{
                padding: '9px 16px',
                background: 'transparent',
                color: '#f295a2',
                border: '1px solid rgba(242, 149, 162, 0.4)',
                cursor: 'pointer',
              }}
            >
              清空异常存档并返回标题页
            </button>
          </div>
        </div>
      </div>
    );
  }
}
