const express = require('express')
const router = express.Router();
const authentication = require('../middlewares/authentication')
const authorization = require('../middlewares/authorization')
const apps = require('../controllers/app.controller')
const i18n = require('../i18n/i18n.config')
const fs = require('fs');
const path = require('path')
const config = require('../config/config');
const moment = require('moment')

function getHiddenAppNames() {
    const hiddenApps = config.getConfig('HIDDEN_APPS')

    if (Array.isArray(hiddenApps)) return hiddenApps.filter(Boolean)
    if (!hiddenApps) return []

    if (typeof hiddenApps === 'string') {
        const trimmedValue = hiddenApps.trim()

        if (trimmedValue.startsWith('[')) {
            try {
                const parsedValue = JSON.parse(trimmedValue)
                return Array.isArray(parsedValue) ? parsedValue.filter(Boolean) : []
            }
            catch {
                return []
            }
        }

        return trimmedValue.split(',').map(appName => appName.trim()).filter(Boolean)
    }

    return []
}

function filterMenuApps(apps) {
    const hiddenAppNames = getHiddenAppNames()
    const visibleApps = []
    const byNameAndLink = new Map()

    for (const app of apps || []) {
        if (hiddenAppNames.includes(app.name)) continue

        // Only identical entries in this section are duplicates; labels and routes may vary by consumer.
        const key = app.link && JSON.stringify([app.name, app.link])
        const existingApp = key && byNameAndLink.get(key)
        if (existingApp) {
            existingApp.type = [...new Set([...(existingApp.type || []), ...(app.type || [])])]
            existingApp.child.push(...(app.child || []))
            continue
        }

        const visibleApp = typeof app.toObject === 'function' ? app.toObject() : { ...app }
        // Children attached to Mongoose documents are not schema fields in toObject().
        visibleApp.child = [...(app.child || [])]
        visibleApps.push(visibleApp)
        if (key) byNameAndLink.set(key, visibleApp)
    }

    for (const app of visibleApps) app.child = filterMenuApps(app.child)
    return visibleApps
}

module.exports.renderWithApps = async function renderWithApps(req, res, next, view, data, id) {
    try {
        var modelName = view.split('/').pop().split('-')[0]
        var viewBase = view.split('-')[0]


        if (!data || data == null) data = { actions: null };
        data.user = req.user;

        data.config = config.getConfig()
        data.moment = moment
        if (config.getFeature('ALWAYS_REFRESH_MENU')) data.apps = await apps.getApplications(req.user)
        else {
            data.apps =  (typeof req.session !== 'undefined' && req.session.hasOwnProperty('apps') &&  req.session.apps.length > 0 && req.session.apps[0].hasOwnProperty('child')) ? req.session.apps : await apps.getApplications(req.user)
        }

        data.apps = filterMenuApps(data.apps)

        req.session.apps = data.apps

        data.sideApps = data.apps.filter(a => a.type.includes('side'))
        data.actionApps = data.apps.filter(a => a.type.includes('action'))
        data.userApps = data.apps.filter(a => a.type.includes('user'))
        data.mainApps = data.apps.filter(a => a.type.includes('main'))
        data.permissions = data.permissions || await authorization.getPermissionsForEntity(modelName, data.user)
        data.currentApp = data.apps.filter(a => a.link == ("/" + view))[0]
        data.view = view

        var model_path = null;
        let controller_path = null;
        for (let i = 0; i < __modelsPath.length; i++) {
            const modelPath = __modelsPath[i];
            if (fs.existsSync(path.join(modelPath, `${modelName}.model.js`))) {
                model_path = path.join(modelPath, `${modelName}.model`)
                controller_path = path.join(modelPath.replace('models', 'controllers'), `${modelName}.controller`)
                break;
            }
        }
        if (model_path == null) return res.render(view, data);
        // var model_path = fs.existsSync(`./models/${modelName}.model.js`) ? `../../models/${modelName}.model` : `../models/${modelName}.model`
        // var controller_path = fs.existsSync(`./controllers/${modelName}.controller.js`) ? `../../controllers/${modelName}.controller` : `../controllers/${modelName}.controller`
        var model = await require(model_path)
        var controller = await require(controller_path)

        if (model) {
            data.model = model
            data.list = viewBase + '-list'
            data.search = viewBase + '-search'
            data.detail = data.permissions.includes('C') ? viewBase : null
        }

        if (id && controller.hasOwnProperty('getObject')) data.object = await controller.getObject(id, req.user)
        else if (id) data.object = await model.findById(id)

        if (id && data.object == null) throw (new Error(i18n.__('OBJECT_NOT_FOUND')))
        else res.render(view, data);
    }
    catch (err) {
        if (err.code === 'MODULE_NOT_FOUND') res.render(view, data);
        else {
            console.error(err);
            next(err, null);
        }
    }
}
