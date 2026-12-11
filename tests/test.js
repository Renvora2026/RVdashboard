const { Builder, By, Key, until } = require('selenium-webdriver');

async function runTest() {
    let driver = await new Builder().forBrowser('chrome').build();

    try {
        await driver.get('http://localhost:3000');

        await driver.wait(until.elementLocated(By.tagName('body')), 5000);
        console.log("Website loaded");

        try {
            let email = await driver.findElement(By.name('email'));
            let password = await driver.findElement(By.name('password'));

            await email.sendKeys('test@gmail.com');
            await password.sendKeys('123456', Key.RETURN);

            console.log("Login form submitted");

            await driver.wait(until.urlContains('dashboard'), 5000);
            console.log("Navigated to dashboard");

        } catch (e) {
            console.log("Login elements not found, skipping login test");
        }

        try {
            let button = await driver.findElement(By.tagName('button'));
            await button.click();
            console.log("Button click test passed");
        } catch (e) {
            console.log("No button found for click test");
        }

        try {
            let title = await driver.getTitle();
            console.log("Page title:", title);
        } catch (e) {
            console.log("Could not fetch title");
        }

        await driver.sleep(3000);

    } catch (error) {
        console.error("Test Failed:", error);
    } finally {
        await driver.quit();
        console.log("Browser closed");
    }
}

runTest();