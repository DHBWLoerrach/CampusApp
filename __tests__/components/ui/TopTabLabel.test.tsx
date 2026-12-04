import { render } from '@testing-library/react-native';
import TopTabLabel from '@/components/ui/TopTabLabel';

describe('TopTabLabel', () => {
  it('emphasizes the focused tab over the others', async () => {
    const { getByText } = await render(
      <>
        <TopTabLabel focused>Heute</TopTabLabel>
        <TopTabLabel focused={false}>Morgen</TopTabLabel>
      </>
    );
    const focused = getByText('Heute').props.style;
    const unfocused = getByText('Morgen').props.style;

    expect(focused.opacity).toBeGreaterThan(unfocused.opacity);
    expect(focused.fontWeight).not.toBe(unfocused.fontWeight);
  });

  it('uses the color passed by the tab bar', async () => {
    const { getByText } = await render(
      <TopTabLabel focused color="red">
        Tab
      </TopTabLabel>
    );

    expect(getByText('Tab').props.style.color).toBe('red');
  });
});
