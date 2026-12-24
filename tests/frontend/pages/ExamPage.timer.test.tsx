// @vitest-environment jsdom

import React from 'react';
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExamPublic, SubmitExamResult } from 'portal-shared';

import ExamPage from '../../../frontend/src/pages/ExamPage';
import { api } from '../../../frontend/src/api';

vi.mock('../../../frontend/src/api', () => ({
    api: {
        getExamPublic: vi.fn(),
        startExam: vi.fn(),
        submitExam: vi.fn(),
    },
}));

const mockedApi = vi.mocked(api);

const TOKEN = 'test-token';
const ROLL = '2026001';
const STORAGE_KEY = `exam-answers:${TOKEN}:${ROLL}`;

class MemoryStorage implements Storage {
    private readonly values = new Map<string, string>();

    get length() {
        return this.values.size;
    }

    clear() {
        this.values.clear();
    }

    getItem(key: string) {
        return this.values.get(key) ?? null;
    }

    key(index: number) {
        return Array.from(this.values.keys())[index] ?? null;
    }

    removeItem(key: string) {
        this.values.delete(key);
    }

    setItem(key: string, value: string) {
        this.values.set(key, String(value));
    }
}

function makeExam(): ExamPublic {
    return {
        title: 'Timer Test Exam',
        starts_at: null,
        ends_at: null,
        story: null,
        questions: [
            {
            type: 'single',
                question: 'What is 2 + 2?',
                options: ['2', '3', '4', '5'],
                marks: 1,
            },
            {
            type: 'single',
                question: 'What is 3 + 3?',
                options: ['5', '6', '7', '8'],
                marks: 1,
            },
        ],
    };
}

function renderExam() {
    return render(
        <MemoryRouter initialEntries={[`/exam/${TOKEN}`]}>
            <Routes>
                <Route path="/exam/:token" element={<ExamPage />} />
            </Routes>
        </MemoryRouter>,
    );
}

async function startExam(remainingSeconds: number | null) {
    vi.useRealTimers();

    const exam = makeExam();

    mockedApi.getExamPublic.mockResolvedValue(exam);
    mockedApi.startExam.mockResolvedValue({
        remaining_seconds: remainingSeconds,
    });

    const rendered = renderExam();

    await screen.findByText('Timer Test Exam');

    fireEvent.change(screen.getByRole('textbox'), {
        target: { value: ROLL },
    });

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /start/i }));
        await Promise.resolve();
        await Promise.resolve();
    });

    expect(screen.getByRole('timer')).toBeTruthy();
    return rendered;
}

async function advanceTime(ms: number) {
    await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });
}

beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

    localStorage.clear();

    mockedApi.getExamPublic.mockReset();
    mockedApi.startExam.mockReset();
    mockedApi.submitExam.mockReset();

    mockedApi.submitExam.mockResolvedValue({
        score: 2,
        max_score: 2,
    });
});

afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('ExamPage timer and persistence', () => {
    it('shows the countdown and updates every second', async () => {
        await startExam(90);

        expect(screen.getByText('01:30')).toBeTruthy();
        expect(screen.getByText('Time left')).toBeTruthy();

        await advanceTime(1000);

        expect(screen.getByText('01:29')).toBeTruthy();
    });

    it('shows elapsed time when remaining_seconds is null', async () => {
        await startExam(null);

        expect(screen.getByText('00:00')).toBeTruthy();
        expect(screen.getByText('Elapsed')).toBeTruthy();

        await advanceTime(2000);

        expect(screen.getByText('00:02')).toBeTruthy();
    });

    it('automatically submits once when the timer reaches zero', async () => {
        let resolveSubmit!: (value: SubmitExamResult) => void;
        mockedApi.submitExam.mockImplementation(
            () => new Promise((resolve) => {
                resolveSubmit = resolve;
            }),
        );

        await startExam(2);

        await advanceTime(1000);

        expect(screen.getByText('00:01')).toBeTruthy();

        fireEvent.click(screen.getByLabelText('4'));

        await advanceTime(1000);

        expect(
            screen.getByText('Time is up, submitting...'),
        ).toBeTruthy();

        expect(
            screen.getAllByRole('radio').every(
                (radio) => (radio as HTMLInputElement).disabled,
            ),
        ).toBe(true);

        expect(
            (screen.getByRole('button', {
                name: /submit exam/i,
            }) as HTMLButtonElement).disabled,
        ).toBe(true);

        expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);

        expect(mockedApi.submitExam).toHaveBeenCalledWith(
            TOKEN,
            ROLL,
            [2, null],
        );

        await act(async () => {
            resolveSubmit({
                score: 2,
                max_score: 2,
            });
            await Promise.resolve();
        });

        await advanceTime(5000);

        expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/score/i)).toBeTruthy();
    });

    it('does not repeatedly submit after an automatic submission fails', async () => {
        mockedApi.submitExam.mockRejectedValue(
            new Error('Submission failed'),
        );

        await startExam(1);

        await advanceTime(1000);

        expect(screen.getByText('Submission failed')).toBeTruthy();

        await advanceTime(5000);

        expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);
    });

    it('saves selected answers in localStorage', async () => {
        await startExam(null);

        await act(async () => {
            fireEvent.click(screen.getByLabelText('4'));
            await Promise.resolve();
        });

        expect(localStorage.getItem(STORAGE_KEY)).toBe(
            JSON.stringify([2, null]),
        );
    });

    it('restores saved answers when the same roll starts again', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([2, 1]));

        const firstRender = await startExam(null);
        firstRender.unmount();

        await startExam(null);

        expect(
            (screen.getByLabelText('4') as HTMLInputElement).checked,
        ).toBe(true);

        expect(
            (screen.getByLabelText('6') as HTMLInputElement).checked,
        ).toBe(true);
    });

    it('ignores answers saved for a different roll', async () => {
        vi.useRealTimers();

        localStorage.setItem(STORAGE_KEY, JSON.stringify([2, 1]));

        const exam = makeExam();
        mockedApi.getExamPublic.mockResolvedValue(exam);
        mockedApi.startExam.mockResolvedValue({
            remaining_seconds: null,
        });

        renderExam();

        await screen.findByText('Timer Test Exam');

        fireEvent.change(screen.getByRole('textbox'), {
            target: { value: 'DIFFERENT-ROLL' },
        });

        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: /start/i }));
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(screen.getByRole('timer')).toBeTruthy();

        expect(
            screen.getAllByRole('radio').every(
                (radio) => !(radio as HTMLInputElement).checked,
            ),
        ).toBe(true);
    });

    it('ignores saved answers with the wrong array length', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([2]));

        await startExam(null);

        expect(
            screen.getAllByRole('radio').every(
                (radio) => !(radio as HTMLInputElement).checked,
            ),
        ).toBe(true);
    });

    it('ignores corrupt JSON in localStorage', async () => {
        localStorage.setItem(STORAGE_KEY, '{invalid json');

        await startExam(null);

        expect(
            screen.getAllByRole('radio').every(
                (radio) => !(radio as HTMLInputElement).checked,
            ),
        ).toBe(true);
    });

    it('removes saved answers after successful submission', async () => {
        await startExam(null);

        await act(async () => {
            fireEvent.click(screen.getByLabelText('4'));
            await Promise.resolve();
        });

        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();

        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: /submit exam/i }),
            );
            await Promise.resolve();
        });

        expect(mockedApi.submitExam).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('clears the interval after the result is displayed', async () => {
        await startExam(90);
        const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

        await act(async () => {
            fireEvent.click(
                screen.getByRole('button', { name: /submit exam/i }),
            );
            await Promise.resolve();
            await Promise.resolve();
        });
        await act(async () => {
            await Promise.resolve();
        });

        expect(screen.getByText(/score/i)).toBeTruthy();
        expect(clearIntervalSpy).toHaveBeenCalled();
        vi.clearAllTimers();
        expect(vi.getTimerCount()).toBe(0);
    });
});
