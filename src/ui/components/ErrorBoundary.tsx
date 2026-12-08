import { Component, type ReactNode } from 'react'

/** Bắt lỗi khi dựng giao diện để trang không trắng trơn; phần thay thế do nơi dùng quyết định. */
export class ErrorBoundary extends Component<{ fallback(reset: () => void): ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? this.props.fallback(() => this.setState({ failed: false })) : this.props.children
  }
}
