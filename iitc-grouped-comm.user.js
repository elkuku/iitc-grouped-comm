// ==UserScript==
// @id iitc-grouped-comm
// @name IITC Plugin: Grouped Comm
// @category Misc
// @version 0.1.0
// @namespace https://tempuri.org/iitc/grouped-comm
// @description Grouped Comm Plugin for IIC
// @match https://intel.ingress.com/*
// @grant none
// ==/UserScript==

// Wrapper function that will be stringified and injected
// into the document. Because of this, normal closure rules
// do not apply here.
function wrapper(plugin_info) {
    // Make sure that window.plugin exists. IITC defines it as a no-op function,
    // and other plugins assume the same.
    if(typeof window.plugin !== 'function') window.plugin = function() {};

    // ID/name of the plugin
    plugin_info.pluginId = 'grouped-comm';

    // ESLint directives for identifiers that are provided externally by the main
    // IITC script or third-party libraries. This prevents editor warnings like
    // "no-undef" and "no-unused-vars" in this file.
    /* global IITC:readonly, L:readonly, $ */
    /* exported setup, changelog */

    var changelog = [];

    // The entry point for this plugin.
    function setup() {

        function getMarkupOrder(data) {
            for (const ent of data.markup) {
                switch (ent[1].plain) {
                    case ' captured ':
                        return 0;
                    case ' deployed a Resonator on ':
                        return 1;
                    case ' linked from ':
                        return 2;
                    case ' created a Control Field @':
                        return 3;
                    case 'Your Portal ':
                        return 4;
                    case 'Your Link ':
                        return 5;
                    case ' Link ':
                        return 6;
                    case ' Control Field @':
                        return 7;
                }
            }
            return 8;
        }

        const parseMsgDataOriginal = IITC.comm.parseMsgData;
        IITC.comm.parseMsgData = function (data) {
            const result = parseMsgDataOriginal(data);
            result.groupKey = `${result.time}-${result.player.name}`;
            result.groupOrder = getMarkupOrder(result);
            return result;
        };

        const renderDataOriginal = IITC.comm.renderData;
        IITC.comm.renderData = function (data, element, likelyWereOldMsgs, sortedGuids) {
            if (!sortedGuids) {
                return renderDataOriginal(data, element, likelyWereOldMsgs, sortedGuids);
            }

            // Messages of one group share the same timestamp, so ordering inside equal
            // timestamps is enough. toSorted() is stable, so everything else keeps the
            // order IITC gave us.
            const guids = sortedGuids
                .filter((guid) => !IITC.comm.declarativeMessageFilter.filterMessage(data[guid][4]))
                .toSorted((a, b) => {
                    const pa = data[a][4];
                    const pb = data[b][4];
                    return pa.time - pb.time
                        || pa.groupKey.localeCompare(pb.groupKey)
                        || pa.groupOrder - pb.groupOrder;
                });

            // Hand IITC a view of the data in which follow-up rows of a group carry an
            // extra class. The stored row HTML stays untouched, since a row's position
            // in its group can change when new messages arrive.
            const view = {};
            let prevGroupKey = null;
            for (const guid of guids) {
                const msg = data[guid];
                const groupKey = msg[4].groupKey;
                view[guid] = groupKey === prevGroupKey
                    ? [msg[0], msg[1], msg[2].replace('class="', 'class="comm-extra-row '), msg[3], msg[4]]
                    : msg;
                prevGroupKey = groupKey;
            }

            return renderDataOriginal(view, element, likelyWereOldMsgs, guids);
        };

        $('<style>').prop('type', 'text/css').text(`
#chat tr.comm-extra-row > td:nth-child(1), #chat tr.comm-extra-row > td:nth-child(2) {
    visibility: hidden;
}

#chat tr:has(+ tr.comm-extra-row) > td {
    padding-bottom: 0;
}
`).appendTo('head');


    }

    // Add an info property for IITC's plugin system
    setup.info = plugin_info;

    // Add the changelog property to the info object for IITC's plugin system
    if (typeof changelog !== 'undefined') setup.info.changelog = changelog;

    // Make sure window.bootPlugins exists and is an array
    if (!window.bootPlugins) window.bootPlugins = [];
    // Add our startup hook
    window.bootPlugins.push(setup);
    // If IITC has already booted, immediately run the 'setup' function
    if (window.iitcLoaded && typeof setup === 'function') setup();
}

// Create a script element to hold our content script
var script = document.createElement('script');
var info = {};

// GM_info is defined by the assorted monkey-themed browser extensions
// and holds information parsed from the script header.
if (typeof GM_info !== 'undefined' && GM_info && GM_info.script) {
    info.script = {
        version: GM_info.script.version,
        name: GM_info.script.name,
        description: GM_info.script.description
    };
}

// Create a text node and our IIFE inside of it
var textContent = document.createTextNode('('+ wrapper +')('+ JSON.stringify(info) +')');
// Add some content to the script element
script.appendChild(textContent);
// Finally, inject it... wherever.
(document.body || document.head || document.documentElement).appendChild(script);
