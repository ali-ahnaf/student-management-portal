import React from 'react';
import { cleanup, screen } from '@testing-library/react';
import type { ExamAnalysis } from 'portal-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../../frontend/src/api';
import ExamAnalysisPage from '../../../frontend/src/pages/ExamAnalysisPage';
import { renderWithRouter } from '../helpers';

function renderPage() {
    renderWithRouter(<ExamAnalysisPage />, { route: '/exams/7/analysis', path: '/exams/:id/analysis' });
}

function analysisWith(percents: number[]): ExamAnalysis {
    return {
        submission_count: 20,
        questions: percents.map((percent, index) => ({
            index,
            question: `Question ${percent}`,
            marks: 1,
            answered: 20,
            correct: 12,
            percent_correct: percent,
            option_counts: [12, 8],
            correct_options: [0],
        })),
    };
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('ExamAnalysisPage', () => {
    it('shows loading while the request is pending', () => {
        vi.spyOn(api, 'getExamAnalysis').mockReturnValue(new Promise(() => { }));
        renderPage();
        expect(screen.getByText('Loading...')).toBeTruthy();
        expect(api.getExamAnalysis).toHaveBeenCalledWith(7);
    });

    it('shows the error message', async () => {
        vi.spyOn(api, 'getExamAnalysis').mockRejectedValue(new Error('Exam not found'));
        renderPage();
        expect(await screen.findByText('Exam not found')).toBeTruthy();
        expect(screen.queryByText('Loading...')).toBeNull();
    });

    it('shows the empty state with no submissions', async () => {
        vi.spyOn(api, 'getExamAnalysis').mockResolvedValue({ submission_count: 0, questions: [] });
        renderPage();
        expect(await screen.findByText('No submissions yet.')).toBeTruthy();
        expect(screen.queryByRole('table')).toBeNull();
    });

    it.each([
        [29, 'Too hard'],
        [30, null],
        [95, null],
        [96, 'Too easy'],
    ])('flags correctly at %i percent (%s)', async (percent, label) => {
        vi.spyOn(api, 'getExamAnalysis').mockResolvedValue(analysisWith([percent]));
        renderPage();
        const row = (await screen.findByText(`Question ${percent}`)).closest('tr')!;
        expect(row.textContent?.includes('Too hard')).toBe(label === 'Too hard');
        expect(row.textContent?.includes('Too easy')).toBe(label === 'Too easy');
        expect(row.classList.contains('row-flagged')).toBe(label !== null);
    });
});