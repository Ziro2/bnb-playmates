# BnB Playmates

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Version](https://img.shields.io/github/v/release/yourusername/bnb-playmates)](https://github.com/yourusername/bnb-playmates/releases)

**Farmhand Companion integration for Bondage Club - find gaming partners and enhance your experience.**

## Overview

BnB Playmates is a userscript designed to integrate seamlessly with the Farmhand Companion browser extension for [Bondage Club](https://www.bondageclub.com/), a popular online kink gaming platform. This script adds features to help you find playmates, track player stats, and automate certain in-game actions.

## Features

### Player Tracking
- **Belly Stage Tracking** - Monitor belly levels (0-8 scale)
- **Breast Stage Tracking** - Monitor breast levels (0-8 scale)
- **Player Pronouns** - Automatic pronoun detection
- **Age Display** - Show player ages in chat

### Farmhand Companion Integration
- Real-time event forwarding to Farmhand Companion
- Playmate detection and notifications
- Automatic stat tracking for all players
- Live monitoring via MutationObserver

### Auto-Actions
- **Auto Birth** - Automatically perform birth actions at full belly stage
- **Cum Detection** - Detect and log cum events
- **Lose Actions** - Automated lose belly/breast commands

### Notifications
- Visual notifications for important events
- Playmate availability alerts
- Action confirmations

## Installation

### Prerequisites

1. **Tampermonkey** or **Violentmonkey** browser extension
2. **Farmhand Companion** browser extension
3. Bondage Club account

### Steps

1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/)
2. Install [Farmhand Companion](https://github.com/yourusername/farmhand-companion) extension
3. Click the button below to install the userscript
4. Navigate to [Bondage Club's Chat Room](https://www.bondageclub.com/Room/ChatRoom)
5. The script will automatically start monitoring

[Install BnB Playmates](https://github.com/yourusername/bnb-playmates/raw/main/bnb-playmates.user.js)

## Configuration

After installation, click the Tampermonkey/Violentmonkey icon → "BnB Playmates" → "Settings" to configure:

| Setting | Description |
|---------|-------------|
| Enabled | Toggle the userscript on/off |
| Debug Mode | Enable detailed console logging |
| Auto Belly Actions | Enable automatic belly actions |
| Auto Breast Actions | Enable automatic breast actions |
| Check Interval | How often to check for new players (ms) |

## Development

### Building

```bash
npm install
npm run build
```

### Testing

```bash
npm test
```

### Local Development

1. Clone the repository
2. Run `npm install` to install dependencies
3. Enable Developer Mode in Tampermonkey/Violentmonkey
4. Click "Create new userscript"
5. Copy the contents of `bnb-playmates.user.js`

## API Usage

The userscript exposes a global `window.BnBPlaymates` object:

```javascript
// Get configuration
const config = BnBPlaymates.Settings.get();

// Set up playmate scanning
BnBPlaymates.PlaymateManager.scan();

// Use utility functions
const stage = BnBPlaymates.Utils.getBellyStage(player);
```

### Farmhand Bridge

```javascript
// Send events to Farmhand Companion
FarmhandBridge.send('eventName', { data: 'value' });

// Get detected players
const players = FarmhandBridge.detect();
```

## Bondage Club Specifics

### Compatible Pages
- `/Room/ChatRoom` - Main chat room
- `/` - Home page (basic features)

### Supported Commands
- `/birth` - Birth action
- `/cum` - Cum action
- `/losebelly` - Lose belly action
- `/losebreast` - Lose breast action

### Data Privacy
This userscript does not collect any personal data. All player stats are processed locally in your browser.

## Browser Support

- Chrome 88+
- Firefox 78+
- Edge 88+
- Opera 74+

## FAQ

**Q: Does this work with Violentmonkey?**  
A: Yes, it works with both Tampermonkey and Violentmonkey.

**Q: Is this safe to use?**  
A: Yes, this script is designed to enhance your gameplay experience without violating Bondage Club's terms of service.

**Q: How do I report a bug?**  
A: Open an issue on [GitHub](https://github.com/yourusername/bnb-playmates/issues)

## Roadmap

- [ ] Multi-language support
- [ ] Custom action triggers
- [ ] Statistics dashboard
- [ ] Mobile support

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Bondage Club](https://www.bondageclub.com/) - The platform this script enhances
- [Farmhand Companion](https://github.com/yourusername/farmhand-companion) - The integration target
