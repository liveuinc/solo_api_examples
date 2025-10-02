const dotenv = require("dotenv");
dotenv.config();

const encodeBase64 = (username, password) => {
    return Buffer.from(`${username}:${password}`).toString("base64");
};

const makeRequest = async (url, method, headers, body = null) => {
    try {
        // Debugging output
        const showDebugOutput = true; //toggle on debugging output of each request here if desired
        if (showDebugOutput) {
            console.log(`Request URL: ${url}`);
            console.log("Request Headers:", headers);
            if (body) console.log("Request Body:", JSON.stringify(body, null, 2));
        }

        const response = await fetch(url, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });

        // Debugging output
        if (showDebugOutput) {
            console.log("Response Status:", response.status);
            console.log("Response Headers:", response.headers);
        }

        // Check if response body is present before parsing
        const contentLength = response.headers.get("content-length");
        if (response.status >= 200 && response.status < 300) {
            if (contentLength === "0" || response.status === 204) {
                if (showDebugOutput) {console.log("No response body.");}
                return null; // No content to parse
            }

            try {
                const responseJson = await response.json();
                if (showDebugOutput) {console.log("Response Body:", responseJson);}
                return responseJson;
            } catch (jsonError) {
                if (showDebugOutput) {console.warn("Response has no JSON body.");}
                return null; // Return null if parsing fails
            }
        }

        throw new Error(`HTTP error! Status: ${response.status}`);
    } catch (error) {
        console.error("Error:", error);
        throw error;
    }
};

const makeRtmpDestination = async (dbId, baseUrl, headers, destName, streamProfile, streamKey, ingressUrl) => {
    const method = 'POST';
    const makeDestUrl = `${baseUrl}/destinations`

    //There are many parameters that can be set, a good method to familiarize yourself with them is to look at already saved destinations 
    const destDefinition = {
        "name": destName,
        "inventoryId": dbId,
        "type": "stream",
        "streamingProvider": "Generic",
        "externalId": streamKey,
        "streamingDestinationOverrides": [
            {
                "streamingProfile": streamProfile
            }
        ],
        "streamingIngest": {
            "primaryUrl": ingressUrl
        }
    }
    const makeDestResponse = await makeRequest(makeDestUrl, method, headers, destDefinition);
    // console.log(makeDestResponse);
    return makeDestResponse;


}

const postData = async () => {
    try {
        //The first two POST requests are the sequence to get a bearer token for the user
        const url = "https://lu-central-api.liveu.tv/auth/login/token_grant";
        const data = { token_type: "sso" };
        
        const authHeader = `Basic ${encodeBase64(process.env.API_USERNAME, process.env.API_PASSWORD)}`;
        const headers = {
            "Content-Type": "application/json",
            "X-API-Key": process.env.API_KEY,
            "Authorization": authHeader
        };

        const responseJson = await makeRequest(url, "POST", headers, data);
        const ssoToken = responseJson["access_token"];
        if (!ssoToken) throw new Error("SSO token not found in response");

        const secondHeaders = {
            "Content-Type": "application/json",
            "Authorization": `luc-sso ${ssoToken}`,
            "X-API-Key": process.env.API_KEY,
        };

        const secondResponseJson = await makeRequest(url, "POST", secondHeaders);
        const bearerToken = secondResponseJson["access_token"];
        if (!bearerToken) throw new Error("Bearer token not found in response");

        //We now have a bearer token for the user, and can do some regular API calls

        const apiUrl = "https://lu-central-api.liveu.tv/rest-v2/v2";
        const apiCallHeaders = {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${bearerToken}`,
            "X-API-Key": process.env.API_KEY,
            "Application-id": process.env.APP_ID
        };

        //The first example is to find the users inventory dbId

        const inventoriesForUsersUrl = `${apiUrl}/inventories`;
        const thirdResponseJson = await makeRequest(inventoriesForUsersUrl, "GET", apiCallHeaders);
        const inventoryDbId = thirdResponseJson[0]["dbId"]; //a little cheat here "assuming" index 0 - all Solo users should be only members of one inventory
        if (!inventoryDbId) throw new Error("DB ID not found in response");

        //now an example call using that inventory dbId to list all the units for the user's login
        const unitsInInventories = `${apiUrl}/inventories/${inventoryDbId}/units?offset=0&limit=1000`;
        const allUnits = await makeRequest(unitsInInventories, "GET", apiCallHeaders);
        
        //This loop looks for a specific unit by "alias" (what the user renamed the unit to), and shows the status for just that unit.
        const lookForUnit = 'Stream_Tools_Demo';
        for (const unit of allUnits) {
            if (unit['alias'] === lookForUnit) {
                const uniqueId = unit['uid']
                const unitStatusUrl = `${apiUrl}/units/${uniqueId}/status`
                const statusResponseJson = await makeRequest(unitStatusUrl, "GET", apiCallHeaders);

                const unitApplications = statusResponseJson['applications'];
                const unitAvailability = statusResponseJson['availability'];
                console.log(`The current state of the unit aliased ${lookForUnit}:`)
                if (unitAvailability === 'online') {
                    if ('video' in unitApplications) {
                        console.log(`Video application running with state ${unitApplications['video']['state']}`)
                    } else {
                        console.log('Unit online but idle.')
                        //In the online but idle state is when we can change a unit's destination - you cannot edit a unit's destination while it is streaming
                        //The workflow is a two step process:
                        //1. create a new destination (which is saved per inventory/user)
                        //IMPORTANT NOTE name must be unique, you will get an error if you try to save a destination with a re-used name
                        //SECOND IMPORTANT NOTE destinations created with the API will not appear today in the Solo portal due to some fancy handling the solo portal does for display destinations,
                        //however, they can be browsed with the API
                        //Last note, this example just hard codxes the Porfile to one that is known to be part of the "Generic" provider.   You can also use the API to return a list of providers first,
                        //then a list of profiles available on each one.  
                        const makeNewDest = false; //set to true if you want to run the example  copde to make a new destination and set it to the unit
                        if (makeNewDest) {
                            const destResults = await makeRtmpDestination(inventoryDbId, apiUrl, apiCallHeaders, 'API Example 3', '1920 x 1080 Widescreen (16:9) 30 fps', '1234', 'rtmp://example.com/live');
                            const newDestID = destResults['id'];
                            if (!newDestID) throw new Error("No Destination ID found in the make-destination response.");

                            //2. set that destination as the destination to be used by the unit
                            const setUnitDestUrl = `${apiUrl}/units/${uniqueId}/destinations/selected`
                            const setUnitDestBody = {
                                "solo": {
                                    "destination": newDestID
                                }
                            }
                            const setDestinationResults = await makeRequest(setUnitDestUrl, 'PUT', apiCallHeaders, setUnitDestBody);
                            console.log(setDestinationResults); //Expect this to be null, as the PUT returns no response body
                        }

                        const selectNewZone = true;
                        if (selectNewZone) {
                            //get a list of all possible zones this unit can use
                            const getSelectedZoneUrl = `${apiUrl}/units/${uniqueId}/selectableChannelsLight`;
                            const getSelectedZoneBody = await makeRequest(getSelectedZoneUrl, 'GET', apiCallHeaders);
                            console.log(getSelectedZoneBody);

                            //now set the unit to use a new zone
                            const setZoneUrl = `${apiUrl}/units/${uniqueId}/channels/selected`
                            const setZoneBody = {
                                "alias": "UK_London"
                            }
                            const setZoneResponse = await makeRequest(setZoneUrl, 'PUT', apiCallHeaders, setZoneBody);
                            console.log(setZoneResponse);
                        }



                    }
                } else {
                    console.log('Unit offline.')
                }

 
            }
        }


    } catch (error) {
        console.error("Error:", error);
    }
};

postData();
