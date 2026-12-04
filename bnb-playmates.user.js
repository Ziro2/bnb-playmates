// ==UserScript==
// @name         BnB Playmates
// @namespace    http://tampermonkey.net/
// @version      1.0.0
// @description  Farmhand Companion integration for Bondage Club
// @author       You
// @match        https://www.bondageclub.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    console.log('BnB Playmates loaded');

    // Configuration
    var CONFIG = { VERSION: '1.0.0', SETTINGS_KEY: 'bnb_playmates_settings' };
    var DEFAULT_SETTINGS = { enabled: true, debug: false, autoBelly: true, autoBreast: true };
    var store = {};

    // Helper functions
    function log(msg) { if (store.debug) console.log('[BnB Playmates] ' + msg); }
    function error(msg) { console.error('[BnB Playmates] ERROR: ' + msg); }

    function say(cmd) {
        if (typeof window.say === 'function') { window.say(cmd); }
        else if (typeof BroadcastChannel !== 'undefined') {
            var channel = new BroadcastChannel('bc_chat');
            channel.postMessage({ cmd: cmd });
        }
        log('Sending: ' + cmd);
    }

    function loadState() {
        try {
            var settings = GM_getValue(CONFIG.SETTINGS_KEY, DEFAULT_SETTINGS);
            store = Object.assign({}, DEFAULT_SETTINGS, settings);
            log('Settings loaded');
        } catch (e) {
            store = DEFAULT_SETTINGS;
            log('Using default settings');
        }
        return store;
    }

    function saveStore() { try { GM_setValue(CONFIG.SETTINGS_KEY, store); } catch (e) {} }
    function getStore() { return store; }

    // Player helpers
    function getPronouns(player) {
        if (!player) return 'they';
        if (player.gender === 1) return 'he/him';
        if (player.gender === 2) return 'she/her';
        if (player.gender === 3) return 'they/them';
        return 'they';
    }

    function getBellyStage(player) {
        return (player && player.characteristic) ? (player.characteristic.belly || 0) : 0;
    }

    function getBreastStage(player) {
        return (player && player.characteristic) ? (player.characteristic.breast || 0) : 0;
    }

    function checkPlayers(players) {
        if (!Array.isArray(players)) return [];
        return players.map(function(p) {
            return {
                player: p,
                bellyStage: getBellyStage(p),
                breastStage: getBreastStage(p),
                pronouns: getPronouns(p),
                needsBirth: getBellyStage(p) === 8 && store.autoBelly,
                needsLoseBelly: getBellyStage(p) > 0 && store.autoBelly,
                needsLoseBreast: getBreastStage(p) > 0 && store.autoBreast
            };
        });
    }

    // Farmhand Companion Bridge
    var FarmhandBridge = {
        bridge: null,
        init: function() {
            try {
                if (typeof window.FarmhandBridge !== 'undefined') {
                    this.bridge = window.FarmhandBridge;
                    log('Bridge connected');
                    return true;
                }
            } catch (e) {
                log('Bridge init error: ' + e);
            }
            return false;
        },
        send: function(evt, data) {
            try {
                if (this.bridge && this.bridge.send) {
                    this.bridge.send({ event: evt, data: data });
                }
            } catch (e) {
                error('Bridge send error: ' + e);
            }
        },
        detect: function() {
            if (this.bridge && typeof this.bridge.detect === 'function') {
                return this.bridge.detect();
            }
            return this._detectFromPage();
        },
        _detectFromPage: function() {
            try {
                if (typeof window.BCG !== 'undefined' && window.BCG.players) {
                    return Object.values(window.BCG.players);
                }
                if (typeof window.g_BCMap !== 'undefined' && window.g_BCMap.playerList) {
                    return Object.values(window.g_BCMap.playerList);
                }
            } catch (e) {
                error('Detection failed: ' + e);
            }
            return [];
        }
    };

    // Player detection
    function detectPlayers() {
        var players = [];
        try {
            players = FarmhandBridge.detect();
        } catch (e) {
            error('Player detection error: ' + e);
        }
        if (players && players.length > 0) {
            log('Found ' + players.length + ' players');
        }
        return players;
    }

    // UI
    function setupUI() {
        try {
            GM_registerMenuCommand('BnB Playmates', function() {
                loadState();
                var players = detectPlayers();
                var msg = 'BnB Playmates v' + CONFIG.VERSION + '\n';
                msg += 'Settings: ' + JSON.stringify(store, null, 2) + '\n';
                msg += 'Players found: ' + players.length;
                alert(msg);
            });
        } catch (e) {
            log('UI setup error: ' + e);
        }
    }

    // Init
    function init() {
        log('Initializing BnB Playmates');
        loadState();
        FarmhandBridge.init();
        setupUI();
        detectPlayers();

        window.BnBPlaymates = {
            init: init,
            log: log,
            error: error,
            say: say,
            loadState: loadState,
            saveStore: saveStore,
            getStore: getStore,
            getPronouns: getPronouns,
            getBellyStage: getBellyStage,
            getBreastStage: getBreastStage,
            checkPlayers: checkPlayers,
            detectPlayers: detectPlayers,
            FarmhandBridge: FarmhandBridge
        };

        log('BnB Playmates initialized');
    }

    // Start
    init();
})();

