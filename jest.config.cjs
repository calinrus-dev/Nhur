module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/apps/expo/src', '<rootDir>/packages'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/apps/expo/src/$1',
    '^@nhur/(core|domain|ui|blocks)$': '<rootDir>/packages/$1/src/index.ts',
    '^@nhur/(core|domain|ui|blocks)/(.*)$': '<rootDir>/packages/$1/src/$2',
  },
  coverageDirectory: '<rootDir>/coverage',
};
