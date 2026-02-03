const axios = require('axios');
const cheerio = require('cheerio');
const { URL } = require('url');

async function getImageDimensions(imageUrl, baseUrl) {
  try {
    // Convert relative URLs to absolute
    const absoluteUrl = new URL(imageUrl, baseUrl).href;
    
    const response = await axios.head(absoluteUrl, {
      timeout: 5000,
      maxRedirects: 5
    });

    // Try to parse dimensions from headers or try a GET request
    const contentType = response.headers['content-type'];
    if (!contentType || !contentType.includes('image')) {
      return null;
    }

    // For actual dimension detection, we'd need to parse image data
    // For now, we'll try to fetch and analyze
    try {
      const imgResponse = await axios.get(absoluteUrl, {
        timeout: 5000,
        responseType: 'arraybuffer',
        maxRedirects: 5
      });

      const buffer = Buffer.from(imgResponse.data);
      const dimensions = getImageDimensionsFromBuffer(buffer);
      return { url: absoluteUrl, ...dimensions };
    } catch (e) {
      return null;
    }
  } catch (e) {
    return null;
  }
}

function getImageDimensionsFromBuffer(buffer) {
  // PNG
  if (buffer.length > 24 && 
      buffer[0] === 0x89 && buffer[1] === 0x50 && 
      buffer[2] === 0x4e && buffer[3] === 0x47) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return { width, height };
  }

  // JPEG
  if (buffer.length > 10 &&
      buffer[0] === 0xff && buffer[1] === 0xd8) {
    // JPEG is complex, we'll try a simplified approach
    let offset = 2;
    while (offset < buffer.length - 8) {
      if (buffer[offset] === 0xff) {
        const marker = buffer[offset + 1];
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          const height = buffer.readUInt16BE(offset + 5);
          const width = buffer.readUInt16BE(offset + 7);
          return { width, height };
        }
        const length = buffer.readUInt16BE(offset + 2);
        offset += length + 2;
      } else {
        offset++;
      }
    }
  }

  // GIF
  if (buffer.length > 10 &&
      buffer[0] === 0x47 && buffer[1] === 0x49 &&
      buffer[2] === 0x46) {
    const width = buffer.readUInt16LE(6);
    const height = buffer.readUInt16LE(8);
    return { width, height };
  }

  // WebP (simplified)
  if (buffer.length > 30 &&
      buffer[0] === 0x52 && buffer[1] === 0x49 &&
      buffer[2] === 0x46 && buffer[3] === 0x46 &&
      buffer[8] === 0x57 && buffer[9] === 0x45 &&
      buffer[10] === 0x42 && buffer[11] === 0x50) {
    // Simplified WebP parsing
    return null; // Skip WebP for now
  }

  return null;
}

async function scrapeImages(urlString) {
  try {
    const response = await axios.get(urlString, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const $ = cheerio.load(response.data);
    const images = [];

    const imgElements = $('img');
    
    for (let i = 0; i < Math.min(imgElements.length, 50); i++) {
      const $img = $(imgElements[i]);
      let imageSrc = $img.attr('src') || $img.attr('data-src');
      
      if (!imageSrc) continue;

      const dimensions = await getImageDimensions(imageSrc, urlString);
      if (dimensions && dimensions.width >= 100 && dimensions.height >= 100) {
        images.push(dimensions);
      }
    }

    return images;
  } catch (error) {
    console.error('Scraping error:', error.message);
    throw error;
  }
}

module.exports = {
  scrapeImages,
  getImageDimensions
};
