import {
  normalizeCanteenData,
  mealsForDate,
  summarizeAllergensAndLabels,
  type CanteenDay,
} from '@/lib/canteenService';

describe('summarizeAllergensAndLabels', () => {
  it('lists allergens that are present', () => {
    const summary = summarizeAllergensAndLabels('', 'Gluten, Milch, Ei');
    expect(summary).toBe('Gluten, Milch, Ei');
  });

  it('does not list an allergen marked as "-frei"', () => {
    const summary = summarizeAllergensAndLabels('glutenfrei', '');
    expect(summary).toBeUndefined();
  });

  it('still lists other allergens when one is marked "-frei"', () => {
    // A gluten-free dish can still contain milk and egg.
    const summary = summarizeAllergensAndLabels('glutenfrei', 'Milch, Ei');
    expect(summary).toBe('Milch, Ei');
  });

  it('lists milk for a lactose-free dish that still contains milk', () => {
    const summary = summarizeAllergensAndLabels('laktosefrei', 'Milch');
    expect(summary).toBe('Milch');
  });

  it('surfaces alcohol as an extra notice', () => {
    const summary = summarizeAllergensAndLabels('Alkohol', '');
    expect(summary).toBe('Alkohol');
  });

  it.each(['alkoholfrei', 'alkoholfreies Bier', 'frei von Alkohol'])(
    'does not surface alcohol for "%s"',
    (label) => {
      expect(summarizeAllergensAndLabels(label, '')).toBeUndefined();
    }
  );

  it('returns undefined when nothing relevant is found', () => {
    expect(summarizeAllergensAndLabels('', '')).toBeUndefined();
  });

  describe('SWFR "Code: Label" entries', () => {
    it('summarizes a real SWFR allergen list in a fixed order', () => {
      const summary = summarizeAllergensAndLabels(
        'alc: mit Alkohol, nF: aus nachhaltigem Fischfang, 4: mit Farbstoff',
        'GlW: Weizen,ML: Milch/Laktose,Se: Sellerie,Sf: Schwefeldioxid/Sulfite,Sn: Senf,Gl: GLUTENHALTIGES Getreide,Fi: Fisch,Ei: Eier'
      );
      expect(summary).toBe(
        'Gluten, Milch, Ei, Fisch, Sellerie, Senf, Sulfite · Alkohol'
      );
    });

    it('recognizes the tree nut group code on its own', () => {
      expect(summarizeAllergensAndLabels('', 'Nu: SCHALENFRÜCHTE/Nüsse')).toBe(
        'Schalenfrüchte'
      );
    });

    it('classifies unknown codes by their label', () => {
      expect(summarizeAllergensAndLabels('', 'NH: Haselnüsse')).toBe(
        'Schalenfrüchte'
      );
      expect(summarizeAllergensAndLabels('', 'Xy: Hühnerei')).toBe('Ei');
    });

    it('lists peanuts only as peanuts, not as tree nuts', () => {
      expect(summarizeAllergensAndLabels('', 'Er: Erdnüsse')).toBe('Erdnuss');
      expect(summarizeAllergensAndLabels('', 'Erdnuss')).toBe('Erdnuss');
      expect(summarizeAllergensAndLabels('', 'Erdnussöl, Walnuss')).toBe(
        'Erdnuss, Schalenfrüchte'
      );
    });

    it('lists squid as a mollusc, not as fish', () => {
      expect(summarizeAllergensAndLabels('', 'Tintenfisch')).toBe('Weichtiere');
      expect(summarizeAllergensAndLabels('', 'Fische')).toBe('Fisch');
    });

    it('does not derive allergens from the labels field', () => {
      expect(
        summarizeAllergensAndLabels('nF: aus nachhaltigem Fischfang', '')
      ).toBeUndefined();
      expect(summarizeAllergensAndLabels('aus der Bäckerei', '')).toBe(
        undefined
      );
    });

    it('trusts a known code even when its label mentions "frei"', () => {
      expect(
        summarizeAllergensAndLabels(
          '',
          'Ei: Freilandeier,ML: Milch (laktosefrei)'
        )
      ).toBe('Milch, Ei');
    });
  });

  describe('free-text entries', () => {
    it('lists every allergen named in one entry', () => {
      expect(summarizeAllergensAndLabels('', 'Milch und Eier')).toBe(
        'Milch, Ei'
      );
      expect(summarizeAllergensAndLabels('', 'Erdnüsse und Haselnüsse')).toBe(
        'Erdnuss, Schalenfrüchte'
      );
    });

    it.each([
      'Ei',
      'Eier',
      'Vollei',
      'Hühnerei',
      'Wachtelei',
      'Flüssigei',
      'Freilandeier',
      'Eigelb',
    ])('recognizes "%s" as egg', (entry) => {
      expect(summarizeAllergensAndLabels('', entry)).toBe('Ei');
    });

    it.each([
      'Bäckerei',
      'Konditorei',
      'Kartoffelbrei',
      'frei',
      'freier',
      'freier Auslauf',
    ])('does not mistake "%s" for egg', (entry) => {
      expect(summarizeAllergensAndLabels('', entry)).toBeUndefined();
    });

    it.each(['glutenfrei', 'Gluten frei', 'Gluten-frei', 'frei von Nüssen'])(
      'ignores the free-from claim "%s"',
      (entry) => {
        expect(summarizeAllergensAndLabels('', entry)).toBeUndefined();
      }
    );

    it('keeps the rest of an entry with a free-from claim', () => {
      expect(summarizeAllergensAndLabels('', 'Milch (laktosefrei)')).toBe(
        'Milch'
      );
      expect(summarizeAllergensAndLabels('', 'Milch (Laktose frei)')).toBe(
        'Milch'
      );
      expect(summarizeAllergensAndLabels('', 'Soja frei von Gentechnik')).toBe(
        'Soja'
      );
      expect(summarizeAllergensAndLabels('', 'Weizen frei von Erdnüssen')).toBe(
        'Gluten'
      );
    });
  });
});

describe('normalizeCanteenData', () => {
  it('parses valid XML into days and meals with prices', () => {
    const xml = [
      '<plan>',
      '  <ort id="677">',
      '    <tagesplan datum="2025-06-23">',
      '      <menue>',
      '        <name>Spaghetti Bolognese</name>',
      '        <art>Hauptgericht</art>',
      '        <preis>',
      '          <studierende>3,50</studierende>',
      '          <angestellte>5,00</angestellte>',
      '        </preis>',
      '      </menue>',
      '    </tagesplan>',
      '  </ort>',
      '</plan>',
    ].join('\n');

    const days = normalizeCanteenData(xml);
    expect(days).toHaveLength(1);
    expect(days[0].date).toBe('2025-06-23');
    expect(days[0].meals).toHaveLength(1);
    expect(days[0].meals[0].title).toBe('Spaghetti Bolognese');
    expect(days[0].meals[0].prices).toEqual({
      Studierende: '3,50',
      Angestellte: '5,00',
    });
  });

  it.each([
    '<plan />',
    '<plan></plan>',
    '<plan><ort id="677" /></plan>',
    '<plan>\n  <!-- comment -->\n  <ort id="677">\n  </ort>\n</plan>',
    '  \n<?xml version="1.0" encoding="UTF-8"?><plan><ort id="677"></ort></plan>',
  ])('returns an empty array for a valid empty plan: %s', (xml) => {
    expect(normalizeCanteenData(xml)).toEqual([]);
  });

  it.each([
    '',
    '   ',
    '<!DOCTYPE html><html><body><br>Wartungsarbeiten</body></html>',
    '<plan><ort id="677"><tagesplan datum="2025-06-23">',
    '<plan></other>',
  ])('rejects empty, truncated or malformed XML: %s', (xml) => {
    expect(() => normalizeCanteenData(xml)).toThrow('Ungültiges XML');
  });

  it.each([
    '<html><body>Wartungsarbeiten</body></html>',
    '<other></other>',
    '<error>Invalid API key</error>',
    '<plan>Fehler</plan>',
    '<plan status="error">Fehler</plan>',
    '<plan /><plan />',
    '<plan><error>Invalid API key</error></plan>',
    '<plan><ort>Fehler</ort></plan>',
    '<plan><ort id="677">Fehler</ort></plan>',
  ])('rejects responses without a valid plan structure: %s', (xml) => {
    expect(() => normalizeCanteenData(xml)).toThrow(
      'Unerwartetes Antwortformat'
    );
  });

  it('produces no meal for a menue without a name', () => {
    const xml = [
      '<plan>',
      '  <ort id="677">',
      '    <tagesplan datum="2025-06-23">',
      '      <menue>',
      '        <art>Hauptgericht</art>',
      '      </menue>',
      '    </tagesplan>',
      '  </ort>',
      '</plan>',
    ].join('\n');

    const days = normalizeCanteenData(xml);
    expect(days).toHaveLength(1);
    expect(days[0].meals).toEqual([]);
  });
});

describe('mealsForDate', () => {
  const meal = { title: 'Spaghetti Bolognese' };

  it('returns meals on an exact ISO date match', () => {
    const days: CanteenDay[] = [{ date: '2025-06-23', meals: [meal] }];
    expect(mealsForDate(days, new Date(2025, 5, 23))).toEqual([meal]);
  });

  it('matches a German-formatted date', () => {
    const days: CanteenDay[] = [{ date: '23.06.2025', meals: [meal] }];
    expect(mealsForDate(days, new Date(2025, 5, 23))).toEqual([meal]);
  });

  it('returns an empty array when no day matches', () => {
    const days: CanteenDay[] = [{ date: '2025-06-23', meals: [meal] }];
    expect(mealsForDate(days, new Date(2025, 5, 24))).toEqual([]);
  });
});
