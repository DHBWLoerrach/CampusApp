import { render } from '@testing-library/react-native';
import BlockPlanScreen from '@/app/(tabs)/schedule/block-plan';

jest.mock('@/components/schedule/BlockPlanView', () => {
  const { Text } = require('react-native');

  return {
    __esModule: true,
    default: () => <Text>block plan</Text>,
  };
});

describe('BlockPlanScreen', () => {
  it('renders the block plan', async () => {
    const { getByText } = await render(<BlockPlanScreen />);

    expect(getByText('block plan')).toBeTruthy();
  });
});
