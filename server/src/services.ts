

export async function getTopTracks(userId: string){
    try {
        const response = await fetch('https://api.spotify.com/v1/me/shows?offset=0&limit=20', {
            headers: {
            //Authorization: 'Bearer ' + accessToken
            }
        });

        if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
        }

        const data = await response.json();
        console.log(data);
    } catch (error) {
        console.error('Error fetching data:', error);
    }
}