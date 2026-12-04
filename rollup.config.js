import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import terser from '@rollup/plugin-terser';

const banner = `/**
 * BnB Playmates - Farmhand Companion Integration
 * Version: ${process.env.npm_package_version || 'dev'}
 * Author: @yourusername
 * License: MIT
 * 
 * Farmhand Companion integration for Bondage Club
 */`;

export default {
  input: 'src/index.js',
  output: {
    file: 'dist/bnb-playmates.user.js',
    format: 'iife',
    name: 'BnBPlaymates',
    sourcemap: true,
    compact: false,
  },
  banner,
  plugins: [
    resolve({
      extensions: ['.js', '.jsx', '.json'],
    }),
    commonjs(),
    json(),
    terser({
      format: {
        comments: 'license',
      },
    }),
  ],
};