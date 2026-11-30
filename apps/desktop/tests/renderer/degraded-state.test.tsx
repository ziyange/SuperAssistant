/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { DegradedState } from '../../src/renderer/degraded-state.js';

test('describes read-only degradation without claiming a retry is safe', () => {
  render(<DegradedState checking={false} taskRead="TASK_ERROR" tasks={[]} onRefresh={() => {}} onManageAgent={() => {}} onManageTasks={() => {}} />);
  expect(screen.getByText(/只读刷新不会授权执行、重试或重派/)).toBeTruthy();
  expect(screen.queryByText(/Retry now/)).toBeNull();
});
