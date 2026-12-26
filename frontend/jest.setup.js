global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const makeIcon = (name) => (props) => React.createElement(Text, props, props.name || name);
  return {
    Feather: makeIcon('Feather'),
    Ionicons: makeIcon('Ionicons'),
  };
});

jest.mock('expo-font', () => ({
  loadAsync: jest.fn(async () => {}),
  isLoaded: jest.fn(() => true),
}));
