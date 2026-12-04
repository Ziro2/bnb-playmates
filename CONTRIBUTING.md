# Contributing to BnB Playmates

Thank you for your interest in contributing to BnB Playmates! This project is designed to enhance the Bondage Club gaming experience by integrating with the Farmhand Companion browser extension.

## What is BnB Playmates?

BnB Playmates is a userscript that provides Farmhand Companion integration for Bondage Club. It helps you find and manage playmates with features including:

- Automatic belly stage tracking (0-8 scale)
- Automatic breast stage tracking (0-8 scale)
- Auto-action system for birth, cum, lose belly, lose breast
- Playmate detection and management in Chat Room
- Real-time player monitoring with MutationObserver

## Requirements

- A Bondage Club account
- Farmhand Companion extension installed
- Tampermonkey or Violentmonkey browser extension

## How to Contribute

### Reporting Issues

If you encounter any bugs or have feature requests, please create an issue in the [GitHub issue tracker](https://github.com/yourusername/bnb-playmates/issues). When reporting issues, please include:

- Your browser and version
- Whether you're using Tampermonkey or Violentmonkey
- Steps to reproduce the issue
- Any error messages you see in the console

### Contributing Code

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Make your changes
4. Run tests (`npm test`)
5. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
6. Push to the branch (`git push origin feature/AmazingFeature`)
7. Open a pull request

### Code Style

Please follow these guidelines:

- Use ES6+ syntax
- Follow existing code patterns
- Keep functions small and focused
- Add JSDoc comments for new functions
- Test in Bondage Club's chat room

### Testing Your Changes

1. Install Tampermonkey or Violentmonkey
2. Go to `chrome://extensions` and enable Developer mode
3. Click "Load unpacked" and select this repository
4. Navigate to Bondage Club's chat room
5. Test your changes

## Development Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/bnb-playmates.git
cd bnb-playmates

# Install dependencies
npm install

# Build the userscript
npm run build

# The output will be in dist/
```

## API Reference

### BnBPlaymates API

The userscript exposes the following API:

- `BnBPlaymates.Settings` - Get and set configuration
- `BnBPlaymates.Storage` - Manage playmate data
- `BnBPlaymates.PlaymateManager` - Scan for playmates
- `BnBPlaymates.Utils` - Utility functions

### Farmhand Bridge

The userscript integrates with Farmhand Companion's bridge API:

- `FarmhandBridge.send()` - Send events to the companion
- `FarmhandBridge.detect()` - Get detected players

## Important Notes for Bondage Club

- This userscript only works on Bondage Club's chat room
- Respect Bondage Club's rules and community guidelines
- Do not use this for cheating or disrupting other players' experience
- The script communicates with Farmhand Companion's bridge server

## License

Please see the [LICENSE](LICENSE) file for more information.

## Contact

For questions or concerns, please open an issue on GitHub.
