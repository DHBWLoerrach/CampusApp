import {
  CalendarError,
  CalendarErrorCode,
  getStructuredTimetable,
  validateCourse,
} from '@/lib/icalService';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('icalService network errors', () => {
  it('includes the HTTP status when the calendar response has no status text', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 500,
      statusText: '',
    } as Response);

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.Http,
      status: 500,
    });
  });

  it('preserves the cause of fetch failures', async () => {
    const cause = new Error('Network failed');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockRejectedValue(cause);

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.Network,
      cause,
    });
  });

  it('does not map aborted requests to calendar network errors', async () => {
    const abortError = Object.assign(new Error('Aborted'), {
      name: 'AbortError',
    });
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockRejectedValue(abortError);

    await expect(getStructuredTimetable('TIF25A')).rejects.toBe(abortError);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('maps failures while reading the response body to a network error', async () => {
    const cause = new Error('Body stream interrupted');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      text: jest.fn().mockRejectedValue(cause),
    } as unknown as Response);

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.Network,
      cause,
    });
  });

  it('returns available lectures with a warning when a recurrence exceeds the work budget', async () => {
    const body = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:large-series',
      'DTSTART:20000101T090000Z',
      'RRULE:FREQ=HOURLY',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:lecture',
      'SUMMARY:Vorlesung',
      'DTSTART:20261103T090000Z',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, text: async () => body } as Response);
    await expect(getStructuredTimetable('TIF25A')).resolves.toMatchObject({
      incomplete: true,
      days: { '2026-11-03': [expect.objectContaining({ title: 'Vorlesung' })] },
    });
  });

  it('preserves the cause of calendar parsing failures', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      text: jest.fn().mockResolvedValue('not an ical document'),
    } as unknown as Response);

    await expect(getStructuredTimetable('TIF25A')).rejects.toEqual(
      expect.objectContaining<Partial<CalendarError>>({
        code: CalendarErrorCode.Parse,
        cause: expect.anything(),
      })
    );
  });
});

describe('icalService course validation', () => {
  it.each([
    '../other',
    'a..b',
    '.tif25a',
    'tif25a.',
    'tif25a/../../owa',
    'tif25a#fragment',
    'tif25a?foo=bar',
    'tif25a@evil.example',
    'tif 25a',
    'a'.repeat(65),
    '-leading-dash',
  ])(
    'rejects invalid course "%s" without sending a network request',
    async (badCourse) => {
      const fetchSpy = jest.spyOn(global, 'fetch');

      await expect(validateCourse(badCourse)).resolves.toBe(false);
      await expect(getStructuredTimetable(badCourse)).rejects.toMatchObject({
        code: CalendarErrorCode.InvalidCourse,
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  );

  it('accepts valid mailbox characters including single dot and plus during course validation', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
    } as unknown as Response);

    await expect(validateCourse('WWI25A')).resolves.toBe(true);
    await expect(validateCourse('st.25a+1')).resolves.toBe(true);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      'https://webmail.dhbw-loerrach.de/owa/calendar/kal-wwi25a-am@dhbw-loerrach.de/Kalender/calendar.ics',
      expect.objectContaining({ method: 'HEAD' })
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      'https://webmail.dhbw-loerrach.de/owa/calendar/kal-st.25a%2B1@dhbw-loerrach.de/Kalender/calendar.ics',
      expect.objectContaining({ method: 'HEAD' })
    );
  });
});

describe('icalService size limits', () => {
  it('rejects oversized calendar responses based on Content-Length', async () => {
    const cancel = jest.fn().mockResolvedValue(undefined);
    let capturedSignal: AbortSignal | undefined;
    jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      capturedSignal = init?.signal ?? undefined;
      return {
        ok: true,
        headers: {
          get: (name: string) =>
            name.toLowerCase() === 'content-length' ? String(20_000_000) : null,
        },
        body: { cancel },
        text: jest.fn(),
      } as unknown as Response;
    });

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.LimitExceeded,
    });
    expect(capturedSignal?.aborted).toBe(true);
    expect(cancel).toHaveBeenCalled();
  });

  it('aborts streaming downloads as soon as the byte limit is exceeded', async () => {
    let chunksRead = 0;
    let canceled = false;
    let capturedSignal: AbortSignal | undefined;
    const chunk = new Uint8Array(3 * 1024 * 1024); // 3 MiB per chunk

    jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      capturedSignal = init?.signal ?? undefined;
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            chunksRead += 1;
            controller.enqueue(chunk);
          },
          cancel() {
            canceled = true;
          },
        },
        { highWaterMark: 0 }
      );
      return {
        ok: true,
        headers: { get: () => null },
        body,
      } as unknown as Response;
    });

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.LimitExceeded,
    });
    expect(chunksRead).toBe(6);
    expect(capturedSignal?.aborted).toBe(true);
    expect(canceled).toBe(true);
  });

  it('counts UTF-8 bytes rather than UTF-16 code units when no stream is available', async () => {
    // 6,000,000 '€' chars = 6,000,000 UTF-16 code units (< 15 MiB), but 18,000,000 UTF-8 bytes (> 15 MiB)
    const multiByteBody = '€'.repeat(6_000_000);
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      headers: { get: () => null },
      text: jest.fn().mockResolvedValue(multiByteBody),
    } as unknown as Response);

    await expect(getStructuredTimetable('TIF25A')).rejects.toMatchObject({
      code: CalendarErrorCode.LimitExceeded,
    });
  });
});
