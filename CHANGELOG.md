# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2024-01-15

### Added
- Initial release of BnB Playmates userscript for Bondage Club
- Farmhand Companion integration via bridge API
- Automatic belly stage tracking (0-8 scale)
- Automatic breast stage tracking (0-8 scale)
- Auto-action system for birth, cum, lose belly, lose breast
- Playmate detection and management in Chat Room
- Real-time player monitoring with MutationObserver
- Customizable settings for all features
- Debug mode and logging utilities
- Keyboard shortcuts for quick commands
- Persistent storage for settings

### Features
- `log(message)` - Log debug messages
- `say(command)` - Send chat commands in Bondage Club
- `getPronouns(player)` - Get player pronouns
- `getBellyStage(player)` - Get belly stage (0-8)
- `getBreastStage(player)` - Get breast stage (0-8)
- `checkPlayers(players)` - Check and process players array
- `handleCommand(command)` - Handle user commands
- `insertStyles()` - Inject custom CSS
- `openPage()` - Open settings page
- `saveSettings(settings)` - Save settings to storage
- `bridgeInstall()` - Install Farmhand Bridge API
- `init()` - Initialize the userscript

### Bridge API
- `window.FarmhandBridge` object for Farmhand Companion integration
- All helper functions exposed for external use

## [0.2.0] - 2024-01-10

### Added
- UI styles and notifications
- Settings panel with options
- Event listeners for chat room
- Player detection system
- MutationObserver for dynamic content

### Changed
- Improved bridge installation
- Enhanced debugging output
- Better error handling

## [0.1.0] - 2024-01-01

### Added
- Project structure setup
- Basic userscript framework
- Tampermonkey/Violentmonkey headers
- GM_storage integration
- Initial settings configuration

---